"""HTTP API for assistants without websockets or MCP (curl with a long-lived token).

GET  /api/homeslice/guide[?house=home]   the guide with this Home Assistant's context
POST /api/homeslice/validate             body: a house as YAML or JSON → its issues
GET  /api/homeslice/houses/<id>          the house as YAML
PUT  /api/homeslice/houses/<id>          body: YAML or JSON; validated, saved (admins)
POST /api/homeslice/houses/<id>/restore  back to the version before the last save (admins)
GET  /api/homeslice/photos/<file>        a photo of the house book or a picture frame (of a private entry: admins)
GET  /api/homeslice/backup               everything in one zip: houses, plan images, models, photos (admins)
POST /api/homeslice/backup               body: such a zip; restored, every file checked (admins)
"""

from __future__ import annotations

from http import HTTPStatus
from typing import Any

from aiohttp import web

from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .backup import MAX_TOTAL, BackupError, async_backup, async_restore
from .const import DOMAIN
from .llm import async_save_text, guide, parse, to_yaml
from .store import ModelError, for_user
from .validate import PHOTO, validate


class GuideView(HomeAssistantView):
    url = "/api/homeslice/guide"
    name = "api:homeslice:guide"

    async def get(self, request: web.Request) -> web.Response:
        hass = request.app[KEY_HASS]
        return web.Response(text=guide(hass, request.query.get("house"), request["hass_user"]), content_type="text/markdown")


class ValidateView(HomeAssistantView):
    url = "/api/homeslice/validate"
    name = "api:homeslice:validate"

    async def post(self, request: web.Request) -> web.Response:
        try:
            issues = validate(parse(await request.text()))
        except ModelError as err:
            return self.json({"valid": False, "issues": [{"severity": "error", "path": "", "message": str(err)}]})
        return self.json({"valid": not any(i["severity"] == "error" for i in issues), "issues": issues})


class HouseView(HomeAssistantView):
    url = "/api/homeslice/houses/{house_id}"
    name = "api:homeslice:house"

    async def get(self, request: web.Request, house_id: str) -> web.Response:
        model = request.app[KEY_HASS].data[DOMAIN]["store"].get(house_id)
        if model is None:
            return self.json_message(f"No house {house_id!r}", HTTPStatus.NOT_FOUND)
        return web.Response(text=to_yaml(for_user(model, request["hass_user"])), content_type="text/yaml")

    async def put(self, request: web.Request, house_id: str) -> web.Response:
        if not request["hass_user"].is_admin:
            return self.json_message("Only an administrator can save a house", HTTPStatus.FORBIDDEN)
        result = await async_save_text(request.app[KEY_HASS], await request.text(), house_id, "assistant:http")
        return self.json(result, HTTPStatus.OK if result["saved"] else HTTPStatus.BAD_REQUEST)


class RestoreView(HomeAssistantView):
    url = "/api/homeslice/houses/{house_id}/restore"
    name = "api:homeslice:restore"

    async def post(self, request: web.Request, house_id: str) -> web.Response:
        if not request["hass_user"].is_admin:
            return self.json_message("Only an administrator can restore a house", HTTPStatus.FORBIDDEN)
        try:
            await request.app[KEY_HASS].data[DOMAIN]["store"].async_restore(house_id)
        except ModelError as err:
            return self.json_message(str(err), HTTPStatus.BAD_REQUEST)
        return self.json({"restored": house_id})


def shows_photo(value: Any, file: str) -> bool:
    """Whether a house has this photo anywhere: in an entry's `photos`, a picture frame, a finish (`photo:<file>@<metres>`), or a note's Markdown."""
    if isinstance(value, dict):
        return any(shows_photo(v, file) for v in value.values())
    if isinstance(value, list):
        return any(shows_photo(v, file) for v in value)
    return isinstance(value, str) and (value == file or f"]({file})" in value or value.split("@")[0] == f"photo:{file}")


class PhotoView(HomeAssistantView):
    """The photos, for who is logged in (a picture on a page: by an address signed for its user).

    Someone who isn't an admin gets those of the houses as they may see them: not a private
    entry's, nor one no house shows (any more).
    """

    url = "/api/homeslice/photos/{file}"
    name = "api:homeslice:photo"

    async def get(self, request: web.Request, file: str) -> web.StreamResponse:
        data = request.app[KEY_HASS].data[DOMAIN]
        user = request["hass_user"]
        # (what may not be seen looks like what isn't there)
        if not PHOTO.match(file) or not (user.is_admin or any(shows_photo(for_user(data["store"].get(h["id"]), user), file) for h in data["store"].summary())):
            return self.json_message("No such photo", HTTPStatus.NOT_FOUND)
        return web.FileResponse(data["assets"].folder("photos") / file, headers={"Cache-Control": "private, max-age=3600"})


class BackupView(HomeAssistantView):
    """Homeslice's own backup, for a script that keeps copies elsewhere (a long-lived token of an admin)."""

    url = "/api/homeslice/backup"
    name = "api:homeslice:backup"

    async def get(self, request: web.Request) -> web.Response:
        if not request["hass_user"].is_admin:
            return self.json_message("Admins only", HTTPStatus.FORBIDDEN)
        blob = await async_backup(request.app[KEY_HASS])
        name = f"homeslice-backup-{dt_util.now().date().isoformat()}.zip"
        return web.Response(body=blob, content_type="application/zip", headers={"Content-Disposition": f'attachment; filename="{name}"'})

    async def post(self, request: web.Request) -> web.Response:
        if not request["hass_user"].is_admin:
            return self.json_message("Admins only", HTTPStatus.FORBIDDEN)
        # (a zip larger than its contents may be is refused before it is read in full)
        if (request.content_length or 0) > MAX_TOTAL:
            return self.json_message("The backup is too large", HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
        try:
            result = await async_restore(request.app[KEY_HASS], await request.read())
        except BackupError as err:
            return self.json_message(str(err), HTTPStatus.BAD_REQUEST)
        return self.json(result)


def async_register_views(hass: HomeAssistant) -> None:
    for view in (GuideView, ValidateView, HouseView, RestoreView, PhotoView, BackupView):
        hass.http.register_view(view())
