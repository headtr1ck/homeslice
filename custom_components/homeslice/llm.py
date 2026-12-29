"""Homeslice for AI assistants.

One guide (guide.md, plus this Home Assistant's floors, areas and entities and the
catalogue of furniture and kinds) and four tools (get the guide, get a house, validate,
save). A conversation agent in Home Assistant (OpenAI, Anthropic, Google, Ollama…) gets
them from the LLM API "Homeslice", or, from Home Assistant 2026.11 on, from the built-in
"Home Assistant" API for administrators (this module is also Core's LLM tools platform);
Home Assistant's MCP Server offers them to external assistants. The websocket and HTTP API
serve the same.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import cache
import json
from pathlib import Path
from typing import Any

import yaml

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import (
    area_registry as ar,
    device_registry as dr,
    entity_registry as er,
    floor_registry as fr,
    llm,
)

from .const import DEFAULT_HOUSE, DOMAIN
from .store import HomesliceStore, ModelError, for_user
from .validate import catalog, describe, validate

try:  # Home Assistant 2026.9+ validates with probatio
    import probatio as vol
except ImportError:  # pragma: no cover
    import voluptuous as vol  # type: ignore[no-redef]

# Home Assistant 2026.10+ has tool results (plain dicts are deprecated there and refused
# after 2027.11) and annotations that tell assistants and MCP clients what a tool does;
# older releases (hacs.json still allows them) get plain dicts and no annotations.
_TOOL_RESULT = getattr(llm, "ToolResult", None)
_TOOL_ANNOTATIONS = getattr(llm, "ToolAnnotations", None)


def _annotations(**kwargs: bool) -> Any:
    return _TOOL_ANNOTATIONS(**kwargs) if _TOOL_ANNOTATIONS else None


def _result(data: dict[str, Any], error: bool = False) -> Any:
    """A tool's answer: a ToolResult where Home Assistant has one, else the plain dict."""
    return _TOOL_RESULT(data=data, error=error) if _TOOL_RESULT else data


READ_ONLY = _annotations(read_only=True, destructive=False, idempotent=True, open_world=False)
# Saving replaces the stored house (the version before it is kept for a restore);
# saving the same YAML again changes nothing, so the tool is idempotent.
WRITES_HOUSE = _annotations(read_only=False, destructive=True, idempotent=True, open_world=False)

LLM_API_ID = "homeslice"
LLM_API_NAME = "Homeslice"
API_PROMPT = (
    "You can draw the user's home as a Homeslice 3D house (levels = Home Assistant floors, "
    "rooms = areas, windows with their blinds and contacts). Before writing or changing a "
    "house, call homeslice__get_guide: it explains the format and lists the real floor, area "
    "and entity ids. Validate with homeslice__validate_house, fix every error, then save with "
    "homeslice__save_house; Home Assistant keeps the previous version for a restore."
)

# entities worth linking, with the device classes that matter
LINKABLE = {
    "light": None,
    "cover": None,
    "binary_sensor": {"door", "window", "opening", "garage_door", "motion", "occupancy", "presence", "moisture", "smoke", "gas"},
    "sensor": {"temperature", "power"},
    "vacuum": None,
    "lawn_mower": None,
    "media_player": None,
    "climate": None,
}


@cache
def _guide_text() -> str:
    """guide.md, read once: async_setup_entry primes it in the executor, so serving the guide never reads a file on the event loop."""
    return (Path(__file__).parent / "guide.md").read_text(encoding="utf-8")


def ha_context(hass: HomeAssistant) -> dict[str, Any]:
    """Floors, areas and the entities to link in each area, with their ids."""
    floors = fr.async_get(hass)
    areas = ar.async_get(hass)
    entities = er.async_get(hass)
    devices = dr.async_get(hass)
    by_area: dict[str, list[dict[str, Any]]] = {}
    for entry in entities.entities.values():
        domain = entry.domain
        if domain not in LINKABLE or entry.hidden_by or entry.entity_category or entry.disabled_by:
            continue
        area_id = entry.area_id or (devices.async_get(entry.device_id).area_id if entry.device_id and devices.async_get(entry.device_id) else None)
        if not area_id:
            continue
        state = hass.states.get(entry.entity_id)
        device_class = (state.attributes.get("device_class") if state else None) or entry.device_class or entry.original_device_class
        wanted = LINKABLE[domain]
        if wanted is not None and device_class not in wanted:
            continue
        item: dict[str, Any] = {"entity_id": entry.entity_id}
        # HA's own display name (the friendly_name attribute is on its way out)
        name = state.name if state else None
        if name:
            item["name"] = name
        if device_class:
            item["device_class"] = device_class
        by_area.setdefault(area_id, []).append(item)
    return {
        "floors": [
            {"floor_id": f.floor_id, "name": f.name, **({"level": f.level} if f.level is not None else {})}
            for f in sorted(floors.async_list_floors(), key=lambda f: (f.level is None, f.level or 0))
        ],
        "areas": [
            {
                "area_id": a.id,
                "name": a.name,
                **({"floor_id": a.floor_id} if a.floor_id else {}),
                **({"entities": sorted(by_area[a.id], key=lambda e: e["entity_id"])} if a.id in by_area else {}),
            }
            for a in sorted(areas.async_list_areas(), key=lambda a: a.name)
        ],
    }


def catalog_text() -> str:
    """The catalogue in short: what types, models, kinds and finishes exist."""
    c = catalog()
    lines = [
        "## Catalogue",
        "",
        f"Floor finishes (room floor): {', '.join(c['floor_finishes'])}.",
        f"Wall finishes (room wall and wall_sides, house facade): {', '.join(c['wall_finishes'])}.",
        "Opening styles: " + "; ".join(f"{t}: {', '.join(s)}" for t, s in c["opening_styles"].items()) + ".",
        "Opening designs (design; a glass door takes the glass ones): " + "; ".join(f"{t}: {', '.join(s)}" for t, s in c["opening_designs"].items()) + ".",
        f"Opening colours (color, shutters): {', '.join(c['opening_colors'])}; heads (head): {', '.join(c['opening_heads'])}.",
        "",
        "Furniture types (default width × depth × height in metres, mount if not the floor):",
    ]
    for t, d in c["furniture_types"].items():
        mount = f", {d['mount']}" if d.get("mount") else ""
        lines.append(f"- {t}: {d['name']}, {d['size'][0]} × {d['size'][1]} × {d['height']}{mount}")
    lines += ["", "Built-in pieces (model: modern:<kind>; type; size; finishes; accents if it has a second colour, the first is the default; tags: what it links to and does):"]
    for m in c["modern"]:
        mount = f", {m['mount']} at {m.get('elevation', 0)} m" if m.get("mount") else ""
        accents = f"; accent {', '.join(m['accents'])}" if m.get("accents") else ""
        tags = f"; tags {', '.join(m['tags'])}" if m.get("tags") else ""
        lines.append(f"- {m['model']} ({m['name']}): type {m['type']}, {m['size'][0]} × {m['size'][1]} × {m['size'][2]}{mount}; {', '.join(m['finishes'])}{accents}{tags}")
    return "\n".join(lines)


def guide(hass: HomeAssistant, house_id: str | None = None, user: Any = None) -> str:
    """The whole guide for an assistant: format, this Home Assistant, the catalogue (and a house, as `user` may see it)."""
    store: HomesliceStore = hass.data[DOMAIN]["store"]
    houses = store.summary()
    context = ha_context(hass)
    parts = [
        _guide_text(),
        "## Home Assistant context",
        "",
        "Houses: " + (", ".join(f"{h['id']} ({h['name']})" for h in houses) if houses else "none yet (create one, id e.g. home)") + ".",
        "",
        "```yaml",
        to_yaml(context).rstrip(),
        "```",
        "",
        catalog_text(),
    ]
    if house_id and store.get(house_id) is not None:
        parts += ["", f"## Current house `{house_id}`", "", "```yaml", to_yaml(for_user(store.get(house_id), user)).rstrip(), "```"]
    return "\n".join(parts) + "\n"


def to_yaml(model: Any) -> str:
    # houses loaded from files carry Home Assistant's YAML node types: plain data first
    return yaml.safe_dump(json.loads(json.dumps(model)), sort_keys=False, allow_unicode=True, width=120)


def parse(text_or_model: Any) -> Any:
    """A house from YAML or JSON text (or already parsed)."""
    if not isinstance(text_or_model, str):
        return text_or_model
    try:
        return yaml.safe_load(text_or_model)
    except yaml.YAMLError as err:
        raise ModelError(f"Not valid YAML: {err}") from err


async def async_save_text(hass: HomeAssistant, text_or_model: Any, house_id: str | None, source: str) -> dict[str, Any]:
    """Validate and save; the result says what happened (errors are not raised)."""
    try:
        model = parse(text_or_model)
    except ModelError as err:
        return {"saved": False, "errors": str(err)}
    issues = validate(model)
    problems = [i for i in issues if i["severity"] == "error"]
    if problems:
        return {"saved": False, "errors": describe(problems), "hint": "Fix these and save again."}
    target = house_id or (model.get("id") if isinstance(model, dict) else None) or DEFAULT_HOUSE
    try:
        await hass.data[DOMAIN]["store"].async_save(target, model, source)
    except ModelError as err:
        return {"saved": False, "errors": str(err)}
    warnings = [i for i in issues if i["severity"] == "warning"]
    return {
        "saved": True,
        "house": target,
        "note": "Saved; the previous version can be restored in the editor (⚙ → Restore previous version).",
        **({"warnings": describe(warnings)} if warnings else {}),
    }


# ----- the LLM API -----


async def _user(hass: HomeAssistant, llm_context: llm.LLMContext) -> Any:
    """Who the assistant works for (None if no one is known: then like someone who isn't an admin)."""
    user_id = llm_context.context.user_id if llm_context.context else None
    return await hass.auth.async_get_user(user_id) if user_id else None


async def _is_admin(hass: HomeAssistant, llm_context: llm.LLMContext) -> bool:
    user_id = llm_context.context.user_id if llm_context.context else None
    if not user_id:
        return False
    user = await hass.auth.async_get_user(user_id)
    return bool(user and user.is_admin)


class GuideTool(llm.Tool):
    name = "homeslice__get_guide"
    title = "Get the Homeslice guide"
    annotations = READ_ONLY
    description = "How to write a Homeslice house (YAML format, rules, examples), this Home Assistant's floors, areas and entities with their ids, and the furniture catalogue. Call it before writing or changing a house."
    parameters = vol.Schema({vol.Optional("house", description="A house id to include (default: none)"): str})
    integration = DOMAIN

    async def async_call(self, hass: HomeAssistant, tool_input: llm.ToolInput, llm_context: llm.LLMContext) -> Any:
        return _result({"guide": guide(hass, tool_input.tool_args.get("house"), await _user(hass, llm_context))})


class GetHouseTool(llm.Tool):
    name = "homeslice__get_house"
    title = "Get a Homeslice house"
    annotations = READ_ONLY
    description = "A Homeslice house as YAML (default: home), or the list of houses."
    parameters = vol.Schema({vol.Optional("house", description="House id (default: home)"): str})
    integration = DOMAIN

    async def async_call(self, hass: HomeAssistant, tool_input: llm.ToolInput, llm_context: llm.LLMContext) -> Any:
        store: HomesliceStore = hass.data[DOMAIN]["store"]
        house_id = tool_input.tool_args.get("house", DEFAULT_HOUSE)
        model = store.get(house_id)
        if model is None:
            return _result({"houses": store.summary(), "note": f"No house {house_id!r}."})
        # private house-book entries only for an admin's assistant
        return _result({"house": house_id, "yaml": to_yaml(for_user(model, await _user(hass, llm_context)))})


class ValidateTool(llm.Tool):
    name = "homeslice__validate_house"
    title = "Check a Homeslice house"
    annotations = READ_ONLY
    description = "Check a Homeslice house (YAML) against the format's rules without saving. Returns its errors and warnings with paths and how to fix them."
    parameters = vol.Schema({vol.Required("yaml", description="The whole house as YAML"): str})
    integration = DOMAIN

    async def async_call(self, hass: HomeAssistant, tool_input: llm.ToolInput, llm_context: llm.LLMContext) -> Any:
        # an invalid house is a successful check, not a failed call: error stays False
        try:
            issues = validate(parse(tool_input.tool_args["yaml"]))
        except ModelError as err:
            return _result({"valid": False, "errors": str(err)})
        problems = [i for i in issues if i["severity"] == "error"]
        return _result({"valid": not problems, **({"issues": describe(issues)} if issues else {})})


class SaveTool(llm.Tool):
    name = "homeslice__save_house"
    title = "Save a Homeslice house"
    annotations = WRITES_HOUSE
    description = "Validate and save a Homeslice house (YAML), replacing the stored one; the previous version is kept for a restore. Needs an administrator."
    parameters = vol.Schema(
        {
            vol.Required("yaml", description="The whole house as YAML"): str,
            vol.Optional("house", description="House id (default: the YAML's id, else home)"): str,
        }
    )
    integration = DOMAIN

    async def async_call(self, hass: HomeAssistant, tool_input: llm.ToolInput, llm_context: llm.LLMContext) -> Any:
        if not await _is_admin(hass, llm_context):
            return _result({"saved": False, "errors": "Only an administrator can save a house."}, error=True)
        # a refused save is an error, so the MCP Server marks it (isError) for the client
        result = await async_save_text(hass, tool_input.tool_args["yaml"], tool_input.tool_args.get("house"), f"assistant:{llm_context.platform}")
        return _result(result, error=not result["saved"])


@dataclass(kw_only=True)
class HomesliceAPI(llm.API):
    """The Homeslice tools for conversation agents and MCP clients."""

    async def async_get_api_instance(self, llm_context: llm.LLMContext) -> llm.APIInstance:
        return llm.APIInstance(api=self, api_prompt=API_PROMPT, llm_context=llm_context, tools=TOOLS)


# One set of tools for both APIs: an agent with "Homeslice" and "Home Assistant" selected
# gets each tool once, because Core drops a tool that two merged APIs share (2026.11+).
# Core also wants a platform's tools named "<domain>__…" (from 2027.3), hence the names.
TOOLS: list[llm.Tool] = [GuideTool(), GetHouseTool(), ValidateTool(), SaveTool()]

# Core's admin-only API for managing Home Assistant itself (2026.11+)
LLM_API_HOME_ASSISTANT = getattr(llm, "LLM_API_HOME_ASSISTANT", "homeassistant")


@callback
def async_get_tools(hass: HomeAssistant, llm_context: llm.LLMContext, api_id: str) -> Any:
    """The LLM tools platform hook (Home Assistant 2026.8+): Homeslice's tools for Core's APIs.

    They go into the "Home Assistant" API, so an administrator's assistant can draw and
    change the house without picking the Homeslice API too; drawing the house is managing
    Home Assistant, and only administrators may save. "Device control" (Assist) is for
    running devices, so it gets none, and neither does any API while Homeslice is not set up.
    """
    if api_id != LLM_API_HOME_ASSISTANT or not hass.config_entries.async_loaded_entries(DOMAIN):
        return None
    from homeassistant.components.llm import LLMTools  # Home Assistant 2026.8+, like this hook

    return LLMTools(tools=TOOLS, prompt=API_PROMPT)


@callback
def async_register_llm_api(hass: HomeAssistant) -> Any:
    """Register the API; returns the callback that unregisters it."""
    return llm.async_register_api(hass, HomesliceAPI(hass=hass, id=LLM_API_ID, name=LLM_API_NAME))

