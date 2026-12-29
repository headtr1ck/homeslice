"""Diagnostics: the stored house models and their broken links."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .repairs import missing
from .store import without_private


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, Any]:
    """Return everything needed to reproduce a rendering problem.

    Without private house-book entries, also for the admin who downloads it: such files get
    attached to public issues.
    """
    store = hass.data[DOMAIN]["store"]
    models = {house["id"]: without_private(store.get(house["id"])) for house in store.summary()}
    return {
        "houses": store.summary(),
        "models": models,
        "broken_links": {
            house_id: [{"kind": k, "ref": r, "where": w} for k, r, w in missing(hass, model)]
            for house_id, model in models.items()
        },
    }
