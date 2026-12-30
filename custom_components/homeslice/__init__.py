"""Homeslice: your house as an interactive, exploded 3D view."""

from __future__ import annotations

from datetime import timedelta
import logging
from pathlib import Path

import voluptuous as vol

from homeassistant.components import panel_custom
from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, ServiceCall, callback
from homeassistant.helpers import area_registry as ar, config_validation as cv, entity_registry as er, floor_registry as fr
from homeassistant.helpers.debounce import Debouncer
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.service import async_register_admin_service
from homeassistant.helpers.start import async_at_started

from .assets import ASSETS_URL, Assets
from .sketchfab import Sketchfab
from .start import Start
from .rest_api import async_register_views
from .llm import _guide_text, async_register_llm_api
from .const import DOMAIN, FRONTEND_FILE, FRONTEND_URL, PANEL_FILE, SHOW_EVENT
from .validate import catalog
from .repairs import async_check_house
from .show import announce, resolve_show
from .store import HomesliceStore
from .underlay import Underlays
from .websocket import async_register_websocket

_LOGGER = logging.getLogger(__name__)

FRONTEND_DIR = Path(__file__).parent / "frontend"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Load the houses, serve the frontend and register the API."""
    data = hass.data.setdefault(DOMAIN, {})
    # the validator's catalogue, read once here rather than on the event loop at the first save
    await hass.async_add_executor_job(catalog)
    # the assistant guide, likewise read once off the event loop
    await hass.async_add_executor_job(_guide_text)

    store = HomesliceStore(hass)
    await store.async_load()
    data["store"] = store
    data["underlays"] = Underlays(hass)
    assets = Assets(hass)
    await hass.async_add_executor_job(assets.ensure_dirs)
    data["assets"] = assets
    data["sketchfab"] = Sketchfab(hass, assets)
    # the editor's start screen, and robot maps caught live (watches go on after a restart)
    if "start" not in data:
        data["start"] = Start(hass)
        await data["start"].async_setup()
    # Phase 1 kept houses as YAML files; import them on first start.
    if not store.houses:
        imported = await store.async_import_files()
        if imported:
            _LOGGER.info("Imported house files: %s", ", ".join(imported))

    # Static paths, extra JS and websocket commands can't be unregistered: once per run.
    if not data.get("registered"):
        bundle = FRONTEND_DIR / FRONTEND_FILE
        version = await hass.async_add_executor_job(_bundle_version, bundle)
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(FRONTEND_URL, str(FRONTEND_DIR), cache_headers=False),
                # Poly Haven's and uploaded models, models waiting for their detail (file names never change: cached); photos need a login (rest_api.py)
                *(StaticPathConfig(f"{ASSETS_URL}/{kind}", str(assets.folder(kind)), cache_headers=True) for kind in ("polyhaven", "textures", "custom", "drafts")),
            ]
        )
        add_extra_js_url(hass, f"{FRONTEND_URL}/{FRONTEND_FILE}?v={version}")
        # the editor: a sidebar page for admins
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=DOMAIN,
            webcomponent_name="homeslice-panel",
            sidebar_title="Homeslice",
            sidebar_icon="mdi:home-floor-3",
            module_url=f"{FRONTEND_URL}/{PANEL_FILE}?v={version}",
            require_admin=True,
        )
        async_register_websocket(hass)
        async_register_views(hass)

        async def import_files(call: ServiceCall) -> None:
            await hass.data[DOMAIN]["store"].async_import_files(force=call.data.get("force", False))

        # (it can replace houses, like the websocket command; automations may run it)
        async_register_admin_service(
            hass, DOMAIN, "import_files", import_files, schema=vol.Schema({vol.Optional("force", default=False): bool})
        )

        async def show(call: ServiceCall) -> None:
            hass.bus.async_fire(SHOW_EVENT, resolve_show(hass, dict(call.data)))

        hass.services.async_register(
            DOMAIN,
            "show",
            show,
            schema=vol.Schema(
                {
                    vol.Optional("area"): str,
                    vol.Optional("floor"): str,
                    vol.Optional("entity_id"): str,
                    vol.Optional("panel"): bool,
                    vol.Optional("isolate"): bool,
                    vol.Optional("popup"): str,
                    vol.Optional("mode"): vol.In(["3d", "tilted", "plan", "side"]),
                    vol.Optional("look"): vol.In(["day", "night", "auto", "white", "blueprint"]),
                    vol.Optional("card"): vol.All(cv.ensure_list, [cv.string]),
                    vol.Optional("seconds"): vol.All(vol.Coerce(int), vol.Range(min=5, max=3600)),
                }
            ),
        )

        async def home(call: ServiceCall) -> None:
            hass.bus.async_fire(SHOW_EVENT, {"home": True, **call.data})

        hass.services.async_register(DOMAIN, "home", home, schema=vol.Schema({vol.Optional("card"): vol.All(cv.ensure_list, [cv.string])}))

        async def announce_action(call: ServiceCall) -> None:
            await announce(hass, dict(call.data), SHOW_EVENT)

        hass.services.async_register(
            DOMAIN,
            "announce",
            announce_action,
            schema=vol.Schema(
                {
                    vol.Required("message"): vol.All(str, vol.Length(min=1, max=500)),
                    vol.Optional("area"): str,
                    vol.Optional("floor"): str,
                    vol.Optional("entity_id"): str,
                    vol.Optional("media_player"): vol.All(cv.ensure_list, [str]),
                    vol.Optional("tts"): str,
                    vol.Optional("card"): vol.All(cv.ensure_list, [cv.string]),
                    vol.Optional("seconds"): vol.All(vol.Coerce(int), vol.Range(min=5, max=3600)),
                }
            ),
        )
        data["registered"] = True

    # Repairs: check every house now, after each change, and when registries change.
    @callback
    def check_all() -> None:
        for house_id in list(store.houses):
            async_check_house(hass, house_id, store.get(house_id))

    debouncer = Debouncer(hass, _LOGGER, cooldown=2, immediate=False, function=check_all)

    @callback
    def registry_changed(event: Event) -> None:
        hass.async_create_task(debouncer.async_call())

    @callback
    def house_changed(house_id: str, model: dict | None) -> None:
        async_check_house(hass, house_id, model)
        if model:
            hass.async_create_background_task(assets.async_ensure_models(model), f"homeslice models {house_id}")

    check_all()
    for house_id in list(store.houses):
        model = store.get(house_id)
        if model:
            hass.async_create_background_task(assets.async_ensure_models(model), f"homeslice models {house_id}")
    entry.async_on_unload(store.async_listen(house_changed))

    # downloads no house uses any more go by themselves (after a week unused): daily, and once started
    async def sweep(*_: object) -> None:
        houses = store.houses.values()
        # the version before each, which a restore brings back, counts as used
        await assets.async_sweep([h.get("model") for h in houses] + [(h.get("previous") or {}).get("model") for h in houses])

    entry.async_on_unload(async_track_time_interval(hass, sweep, timedelta(days=1)))
    entry.async_on_unload(async_at_started(hass, sweep))

    # models kept before: ones stored cut off downloaded again, then all made light (fewer
    # triangles, smaller pictures), once, in the background
    async def light() -> None:
        await data["sketchfab"].async_repair()
        await assets.async_shrink_all()

    async def shrink(*_: object) -> None:
        hass.async_create_background_task(light(), "homeslice shrink models")

    entry.async_on_unload(async_at_started(hass, shrink))
    # the tools for AI assistants (conversation agents, and MCP clients through MCP Server)
    entry.async_on_unload(async_register_llm_api(hass))
    for event_type in (
        ar.EVENT_AREA_REGISTRY_UPDATED,
        fr.EVENT_FLOOR_REGISTRY_UPDATED,
        er.EVENT_ENTITY_REGISTRY_UPDATED,
    ):
        entry.async_on_unload(hass.bus.async_listen(event_type, registry_changed))
    entry.async_on_unload(debouncer.async_shutdown)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """The frontend and API stay registered until restart."""
    return True


def _bundle_version(bundle: Path) -> str:
    """Cache-busting token: the bundle's modification time."""
    try:
        return str(int(bundle.stat().st_mtime))
    except OSError:
        _LOGGER.error("Frontend bundle %s is missing; build the frontend first", bundle)
        return "missing"
