"""House models in Home Assistant's storage (included in HA backups)."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
import logging
import re
from typing import Any
from uuid import uuid4

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from homeassistant.util.yaml import load_yaml

from .const import DOMAIN, MODEL_DIR
from .validate import catalog, describe, errors

_LOGGER = logging.getLogger(__name__)

STORAGE_VERSION = 1
# named versions kept per house (the oldest goes when another is kept)
MAX_VERSIONS = 30
HOUSE_ID = re.compile(r"^[a-z0-9_]+$")

Listener = Callable[[str, dict[str, Any] | None], None]


def without_private(value: Any) -> Any:
    """The house with every private house-book entry taken out: an `info` with `private: true`,
    and any listed item with it (a private note in `notes`).

    Walks the whole house rather than a list of places, so wherever they may be, private
    entries never leave Home Assistant for someone who isn't an admin.
    """
    if isinstance(value, dict):
        return {
            k: without_private(v)
            for k, v in value.items()
            if not (k == "info" and isinstance(v, dict) and v.get("private") is True)
        }
    if isinstance(value, list):
        return [without_private(v) for v in value if not (isinstance(v, dict) and v.get("private") is True)]
    return value


def for_user(model: Any, user: Any) -> Any:
    """The house as this user may see it: all of it for admins, without private entries for the others."""
    if model is None or (user is not None and getattr(user, "is_admin", False)):
        return model
    return without_private(model)


def migrate(model: Any) -> Any:
    """The house with pieces under older names named as the piece they are now, with the
    options those names stood for (`modern:tree_birch` becomes `modern:tree_deciduous`,
    species birch); the piece's own options are kept (renamed where their values were).

    The table is the editor's (catalog.json `folded`), so the card, the editor and stored
    houses agree on what an older name means.
    """
    folded = catalog().get("folded", {})

    def piece(item: Any) -> Any:
        if not isinstance(item, dict):
            return item
        name = item.get("model")
        old = folded.get(name[7:]) if isinstance(name, str) and name.startswith("modern:") else None
        if not old:
            return item
        own = item.get("options") if isinstance(item.get("options"), dict) else {}
        renamed = old.get("renamed", {})
        options = {**old["options"], **{k: renamed.get(k, {}).get(v, v) for k, v in own.items()}}
        return {**item, "model": f"modern:{old['kind']}", **({"options": options} if options else {})}

    def walk(value: Any) -> Any:
        if isinstance(value, dict):
            return {
                k: [piece(walk(v)) for v in val] if k == "furniture" and isinstance(val, list) else walk(val)
                for k, val in value.items()
            }
        if isinstance(value, list):
            return [walk(v) for v in value]
        return value

    return walk(model)


class ModelError(HomeAssistantError):
    """A model that can't be stored."""


def check_model(model: Any) -> dict[str, Any]:
    """The house file's rules (the editor's, see validate.py); errors stop the save."""
    if not isinstance(model, dict):
        raise ModelError("The house model must be a mapping")
    problems = errors(model)
    if problems:
        raise ModelError("The house has errors:\n" + describe(problems))
    return model


@dataclass
class HomesliceStore:
    """All houses, keyed by house id."""

    hass: HomeAssistant
    store: Store[dict[str, Any]] = field(init=False)
    houses: dict[str, dict[str, Any]] = field(default_factory=dict)
    _listeners: list[Listener] = field(default_factory=list)

    def __post_init__(self) -> None:
        self.store = Store(self.hass, STORAGE_VERSION, DOMAIN)

    async def async_load(self) -> None:
        """Load stored houses."""
        data = await self.store.async_load() or {}
        self.houses = data.get("houses", {})
        # pieces under older names (the trees and bushes before they had species) as they are now
        changed = False
        for house in self.houses.values():
            for version in (house, house.get("previous"), *house.get("versions", [])):
                if version and (model := migrate(version["model"])) != version["model"]:
                    version["model"] = model
                    changed = True
        if changed:
            await self.store.async_save(self._data())

    def _data(self) -> dict[str, Any]:
        return {"houses": self.houses}

    @callback
    def async_listen(self, listener: Listener) -> Callable[[], None]:
        """Call `listener(house_id, model_or_None)` on every change."""
        self._listeners.append(listener)
        return lambda: self._listeners.remove(listener)

    def get(self, house_id: str) -> dict[str, Any] | None:
        """The stored model of a house."""
        house = self.houses.get(house_id)
        return house["model"] if house else None

    def summary(self) -> list[dict[str, Any]]:
        """Houses for listings (with the version a restore would bring back)."""
        return [
            {
                "id": house_id,
                "name": house["model"].get("name", house_id),
                "updated": house["updated"],
                "source": house["source"],
                **(
                    {"previous": {"updated": house["previous"]["updated"], "source": house["previous"]["source"]}}
                    if house.get("previous")
                    else {}
                ),
            }
            for house_id, house in sorted(self.houses.items())
        ]

    async def async_save(self, house_id: str, model: Any, source: str) -> None:
        """Store a model and notify listeners; the version it replaces is kept for a restore."""
        if not HOUSE_ID.match(house_id):
            raise ModelError(f"Invalid house id {house_id!r}: use lower-case letters, digits and _")
        # pieces under older names (from an assistant, a file) as they are now
        model = migrate(model)
        check_model(model)
        current = self.houses.get(house_id)
        previous = current.get("previous") if current else None
        if current and current["model"] != model:
            previous = {k: current[k] for k in ("model", "updated", "source")}
        self.houses[house_id] = {
            "model": model,
            "updated": dt_util.utcnow().isoformat(),
            "source": source,
            **({"previous": previous} if previous else {}),
            **({"versions": current["versions"]} if current and current.get("versions") else {}),
        }
        await self.store.async_save(self._data())
        for listener in list(self._listeners):
            listener(house_id, model)

    async def async_restore(self, house_id: str) -> None:
        """Swap a house with the version before its last save (a second restore swaps back)."""
        current = self.houses.get(house_id)
        if not current or not current.get("previous"):
            raise ModelError(f"House {house_id!r} has no previous version")
        previous = current["previous"]
        self.houses[house_id] = {
            **previous,
            "previous": {k: current[k] for k in ("model", "updated", "source")},
            **({"versions": current["versions"]} if current.get("versions") else {}),
        }
        await self.store.async_save(self._data())
        for listener in list(self._listeners):
            listener(house_id, previous["model"])

    # ----- named versions: the house as it was at a moment worth keeping ("before the renovation") -----

    def versions(self, house_id: str) -> list[dict[str, Any]]:
        """A house's kept versions, newest first: id, name, when."""
        house = self.houses.get(house_id) or {}
        return [{k: v[k] for k in ("id", "name", "saved")} for v in reversed(house.get("versions", []))]

    def version(self, house_id: str, version_id: str) -> dict[str, Any] | None:
        """A kept version's model."""
        house = self.houses.get(house_id) or {}
        return next((v["model"] for v in house.get("versions", []) if v["id"] == version_id), None)

    async def async_keep_version(self, house_id: str, name: str, model: Any = None, saved: str | None = None) -> str:
        """Keep the house as it is now (or the given model) under a name; the oldest go past MAX_VERSIONS."""
        house = self.houses.get(house_id)
        if not house:
            raise ModelError(f"No house {house_id!r}")
        name = name.strip()[:80]
        if not name:
            raise ModelError("A version needs a name")
        version_id = uuid4().hex[:12]
        kept = {"id": version_id, "name": name, "saved": saved or dt_util.utcnow().isoformat(), "model": migrate(model if model is not None else house["model"])}
        house["versions"] = [*house.get("versions", []), kept][-MAX_VERSIONS:]
        await self.store.async_save(self._data())
        return version_id

    async def async_delete_version(self, house_id: str, version_id: str) -> None:
        """Forget a kept version."""
        house = self.houses.get(house_id) or {}
        left = [v for v in house.get("versions", []) if v["id"] != version_id]
        if len(left) == len(house.get("versions", [])):
            raise ModelError(f"No version {version_id!r}")
        if left:
            house["versions"] = left
        else:
            house.pop("versions", None)
        await self.store.async_save(self._data())

    async def async_delete(self, house_id: str) -> None:
        """Remove a house."""
        if self.houses.pop(house_id, None) is None:
            return
        await self.store.async_save(self._data())
        for listener in list(self._listeners):
            listener(house_id, None)

    async def async_import_files(self, force: bool = False) -> list[str]:
        """Import every <config>/homeslice/*.yaml; the file name is the house id.

        Houses last saved in the editor are skipped unless `force`, so a file never
        silently overwrites editor changes.
        """
        directory = Path(self.hass.config.path(MODEL_DIR))
        files = await self.hass.async_add_executor_job(
            lambda: sorted(directory.glob("*.yaml")) if directory.is_dir() else []
        )
        imported = []
        for path in files:
            house_id = path.stem
            current = self.houses.get(house_id)
            # saved in the editor or by an assistant: a file never overwrites that silently
            if current and not current["source"].startswith("file:") and not force:
                _LOGGER.warning("Not importing %s: the house was edited in the editor (use force)", path.name)
                continue
            try:
                model = await self.hass.async_add_executor_job(load_yaml, str(path))
                await self.async_save(house_id, model, f"file:{path.name}")
            except (HomeAssistantError, ModelError) as err:
                _LOGGER.error("Could not import %s: %s", path, err)
                continue
            imported.append(house_id)
        return imported
