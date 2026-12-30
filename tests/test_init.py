"""Integration tests: storage, websocket API, file import and repairs."""

from __future__ import annotations

import base64
import json
from datetime import timedelta
from pathlib import Path
import struct
from typing import Any

import pytest

from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar, issue_registry as ir
from homeassistant.util import dt as dt_util

from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

DOMAIN = "homeslice"

HOUSE_YAML = """
schema: 2
id: home
outline: { rect: [0, 0, 8, 10] }
levels:
  - id: ground
    rooms:
      - { id: living, area_id: living_room, rect: [0, 0, 8, 10] }
"""


def model(area: str = "living_room", cover: str | None = None) -> dict[str, Any]:
    openings = [{"room": "living", "side": "south", "at": 1, "width": 2, "cover": cover}] if cover else []
    return {
        "schema": 2,
        "id": "home",
        "outline": {"rect": [0, 0, 8, 10]},
        "levels": [{"id": "ground", "rooms": [{"id": "living", "area_id": area, "rect": [0, 0, 8, 10]}], "openings": openings}],
    }


@pytest.fixture
async def setup(hass: HomeAssistant, tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Set up Homeslice with a house-file folder holding one house."""
    # an absolute MODEL_DIR makes hass.config.path() return it unchanged
    monkeypatch.setattr("custom_components.homeslice.store.MODEL_DIR", str(tmp_path / "homeslice"))
    monkeypatch.setattr("custom_components.homeslice.assets.MODEL_DIR", str(tmp_path / "homeslice"))
    monkeypatch.setattr("custom_components.homeslice.assets.CACHE_DIR", str(tmp_path / ".cache"))
    (tmp_path / "homeslice").mkdir()
    (tmp_path / "homeslice" / "home.yaml").write_text(HOUSE_YAML)
    ar.async_get(hass).async_create("Living Room")
    entry = MockConfigEntry(domain=DOMAIN, title="Homeslice")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def test_imports_house_files_on_first_start(hass: HomeAssistant, setup, hass_ws_client) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/houses"})
    msg = await client.receive_json()
    assert [h["id"] for h in msg["result"]] == ["home"]
    assert msg["result"][0]["source"] == "file:home.yaml"

    await client.send_json_auto_id({"type": "homeslice/model", "house": "home"})
    msg = await client.receive_json()
    assert msg["result"]["levels"][0]["rooms"][0]["area_id"] == "living_room"


async def test_save_validates_and_notifies_subscribers(hass: HomeAssistant, setup, hass_ws_client) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/subscribe", "house": "home"})
    assert (await client.receive_json())["success"]
    first = await client.receive_json()
    assert first["event"]["model"]["id"] == "home"

    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": {"schema": 3}})
    msg = await client.receive_json()
    assert msg["error"]["code"] == "invalid_model"
    assert "schema" in msg["error"]["message"]

    changed = model()
    changed["name"] = "Renamed"
    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": changed})
    # the subscription event and the save result may arrive in either order
    messages = [await client.receive_json(), await client.receive_json()]
    event = next(m for m in messages if m.get("type") == "event")
    assert event["event"]["model"]["name"] == "Renamed"
    assert any(m.get("type") == "result" and m["success"] for m in messages)


def test_older_pieces_are_named_as_they_are_now() -> None:
    from custom_components.homeslice.store import migrate

    house = model()
    house["levels"][0]["rooms"][0]["furniture"] = [
        {"type": "tree_small", "at": [1, 1], "model": "modern:tree_birch", "options": {"variant": "3"}},
        {"type": "flower_bed", "at": [3, 1], "model": "modern:lavender"},
        {"type": "kitchen", "at": [5, 1], "model": "modern:kitchen_sink_unit", "options": {"fronts": "drawer"}},
        {"type": "tree", "at": [6, 1], "model": "modern:tree_deciduous", "options": {"species": "oak"}},
    ]
    pieces = migrate(house)["levels"][0]["rooms"][0]["furniture"]
    assert pieces[0] == {"type": "tree_small", "at": [1, 1], "model": "modern:tree_deciduous", "options": {"species": "birch", "variant": "3"}}
    assert pieces[1]["model"] == "modern:flower_bed" and pieces[1]["options"] == {"species": "lavender", "edging": "none"}
    # an option whose values were renamed when it was folded
    assert pieces[2]["options"] == {"top": "sink", "fronts": "panel_drawer"}
    assert pieces[3] == house["levels"][0]["rooms"][0]["furniture"][3]
    assert migrate(model()) == model()


async def test_stored_houses_with_older_pieces_are_migrated_on_load(hass: HomeAssistant, hass_storage: dict[str, Any], tmp_path: Path, monkeypatch: pytest.MonkeyPatch, hass_ws_client) -> None:
    garden = model()
    garden["levels"][0]["rooms"][0]["furniture"] = [{"type": "pine", "at": [1, 1], "model": "modern:tree_pine"}, {"type": "bush", "at": [2, 2], "model": "modern:rose_bush"}]
    hass_storage[DOMAIN] = {"version": 1, "minor_version": 1, "key": DOMAIN, "data": {"houses": {"home": {"model": garden, "updated": "2026-01-01T00:00:00+00:00", "source": "editor"}}}}
    monkeypatch.setattr("custom_components.homeslice.store.MODEL_DIR", str(tmp_path / "none"))
    monkeypatch.setattr("custom_components.homeslice.assets.MODEL_DIR", str(tmp_path / "none"))
    monkeypatch.setattr("custom_components.homeslice.assets.CACHE_DIR", str(tmp_path / ".cache"))
    entry = MockConfigEntry(domain=DOMAIN, title="Homeslice")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/model", "house": "home"})
    pieces = (await client.receive_json())["result"]["levels"][0]["rooms"][0]["furniture"]
    assert [(p["model"], p["options"]) for p in pieces] == [("modern:tree_conifer", {"species": "pine"}), ("modern:shrub", {"species": "rose"})]
    # and written back, so the stored house names them so too
    stored = hass_storage[DOMAIN]["data"]["houses"]["home"]["model"]["levels"][0]["rooms"][0]["furniture"]
    assert stored[0]["model"] == "modern:tree_conifer"


async def test_non_admins_cannot_save(hass: HomeAssistant, setup, hass_ws_client, hass_read_only_access_token) -> None:
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": model()})
    msg = await client.receive_json()
    assert msg["error"]["code"] == "unauthorized"
    # reading is fine
    await client.send_json_auto_id({"type": "homeslice/model", "house": "home"})
    assert (await client.receive_json())["success"]


async def test_delete_and_unknown_house(hass: HomeAssistant, setup, hass_ws_client) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/model/delete", "house": "home"})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/model", "house": "home"})
    assert (await client.receive_json())["error"]["code"] == "not_found"


async def test_repairs_follow_broken_links(hass: HomeAssistant, setup, hass_ws_client) -> None:
    issues = ir.async_get(hass)
    assert not [i for (d, i) in issues.issues if d == DOMAIN]

    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {"type": "homeslice/model/save", "house": "home", "model": model(area="cellar", cover="cover.gone")}
    )
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    assert sorted(i for (d, i) in issues.issues if d == DOMAIN) == [
        "home_missing_area_cellar",
        "home_missing_entity_cover.gone",
    ]
    assert issues.async_get_issue(DOMAIN, "home_missing_area_cellar").translation_placeholders["room"] == "living"

    # creating the area fixes that issue once the registry change is noticed
    ar.async_get(hass).async_create("Cellar")
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=5))
    await hass.async_block_till_done()
    assert sorted(i for (d, i) in issues.issues if d == DOMAIN) == ["home_missing_entity_cover.gone"]


async def test_repairs_name_a_rooms_missing_sensor(hass: HomeAssistant, setup, hass_ws_client) -> None:
    house = model()
    house["levels"][0]["rooms"][0] |= {"temperature": "sensor.gone", "humidity": "none"}
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": house})
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    issue = ir.async_get(hass).async_get_issue(DOMAIN, "home_missing_entity_sensor.gone")
    assert issue.translation_key == "missing_entity_room"
    assert issue.translation_placeholders["room"] == house["levels"][0]["rooms"][0]["id"]


async def test_import_files_service_overwrites(hass: HomeAssistant, setup, hass_ws_client, tmp_path: Path) -> None:
    (tmp_path / "homeslice" / "home.yaml").write_text(HOUSE_YAML.replace("id: home", "id: home\nname: From file"))
    await hass.services.async_call(DOMAIN, "import_files", blocking=True)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/model", "house": "home"})
    assert (await client.receive_json())["result"]["name"] == "From file"


async def test_only_admins_import_files(hass: HomeAssistant, setup, hass_admin_user, hass_read_only_user) -> None:
    """It can replace houses; an automation (no user) may run it, too (above)."""
    from homeassistant.core import Context
    from homeassistant.exceptions import Unauthorized

    with pytest.raises(Unauthorized):
        await hass.services.async_call(DOMAIN, "import_files", {"force": True}, blocking=True, context=Context(user_id=hass_read_only_user.id))
    await hass.services.async_call(DOMAIN, "import_files", {"force": True}, blocking=True, context=Context(user_id=hass_admin_user.id))


async def test_diagnostics_leave_out_private_entries(hass: HomeAssistant, setup) -> None:
    """The file is attached to public issues: no private entry or note, nor what one links to."""
    from custom_components.homeslice.diagnostics import async_get_config_entry_diagnostics

    store = hass.data[DOMAIN]["store"]
    house = store.get("home")
    room = house["levels"][0]["rooms"][0]
    room["info"] = {"note": "Paint: white", "notes": [{"text": "Door code 4711", "private": True}]}
    room.setdefault("furniture", []).append({"type": "shelf", "at": [1, 1], "info": {"name": "Alarm panel", "note": "Code 1234", "private": True}})
    await store.async_save("home", house, "test")
    data = await async_get_config_entry_diagnostics(hass, hass.config_entries.async_entries(DOMAIN)[0])
    assert "Paint: white" in str(data) and data["houses"][0]["id"] == "home"
    assert "4711" not in str(data) and "1234" not in str(data) and "Alarm panel" not in str(data)


async def test_editor_panel_is_admin_only(hass: HomeAssistant, setup) -> None:
    panel = hass.data["frontend_panels"]["homeslice"]
    assert panel.require_admin
    assert panel.config["_panel_custom"]["name"] == "homeslice-panel"


async def test_import_skips_houses_edited_in_the_editor(hass: HomeAssistant, setup, hass_ws_client, tmp_path: Path) -> None:
    client = await hass_ws_client(hass)
    edited = model()
    edited["name"] = "Edited"
    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": edited})
    assert (await client.receive_json())["success"]

    await hass.services.async_call(DOMAIN, "import_files", blocking=True)
    await client.send_json_auto_id({"type": "homeslice/model", "house": "home"})
    assert (await client.receive_json())["result"]["name"] == "Edited"

    await hass.services.async_call(DOMAIN, "import_files", {"force": True}, blocking=True)
    await client.send_json_auto_id({"type": "homeslice/model", "house": "home"})
    assert "name" not in (await client.receive_json())["result"]


PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="


async def test_underlays_are_stored_per_level_admin_only(
    hass: HomeAssistant, setup, hass_ws_client, hass_read_only_access_token
) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/underlay/get", "house": "home", "level": "ground"})
    assert (await client.receive_json())["result"] is None
    await client.send_json_auto_id({"type": "homeslice/underlay/set", "house": "home", "level": "ground", "place": {"origin": [0, 0], "scale": 0.01}})
    assert (await client.receive_json())["error"]["code"] == "invalid_underlay"  # no image yet
    await client.send_json_auto_id({"type": "homeslice/underlay/set", "house": "home", "level": "ground", "image": "data:text/html,<b>"})
    assert (await client.receive_json())["error"]["code"] == "invalid_underlay"
    await client.send_json_auto_id({"type": "homeslice/underlay/set", "house": "home", "level": "ground", "image": PNG, "opacity": 0.5})
    assert (await client.receive_json())["result"] == {"opacity": 0.5}
    await client.send_json_auto_id(
        {"type": "homeslice/underlay/set", "house": "home", "level": "ground", "place": {"origin": [1, 2], "scale": 0.02}}
    )
    assert (await client.receive_json())["result"]["place"] == {"origin": [1.0, 2.0], "scale": 0.02, "rotation": 0}
    ruler = {"a": [10, 20], "b": [210, 20]}
    await client.send_json_auto_id(
        {"type": "homeslice/underlay/set", "house": "home", "level": "ground", "place": {"origin": [1, 2], "scale": 0.02, "rotation": 1.5, "ruler": ruler}}
    )
    assert (await client.receive_json())["result"]["place"]["ruler"] == {"a": [10.0, 20.0], "b": [210.0, 20.0]}
    await client.send_json_auto_id(
        {"type": "homeslice/underlay/set", "house": "home", "level": "ground", "place": {"origin": [1, 2], "scale": 0.02, "ruler": {"a": [1, 2]}}}
    )
    assert not (await client.receive_json())["success"]
    # the robot's map picture it came from (an image entity, nothing else)
    await client.send_json_auto_id({"type": "homeslice/underlay/set", "house": "home", "level": "ground", "source": "image.saros_map"})
    assert (await client.receive_json())["result"]["source"] == "image.saros_map"
    await client.send_json_auto_id({"type": "homeslice/underlay/set", "house": "home", "level": "ground", "source": "camera.front"})
    assert not (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/underlay/get", "house": "home", "level": "ground"})
    got = (await client.receive_json())["result"]
    assert got["image"] == PNG and got["opacity"] == 0.5 and got["source"] == "image.saros_map"
    # a second backdrop for the same level (a robot's map beside the floor plan)
    await client.send_json_auto_id({"type": "homeslice/underlay/set", "house": "home", "level": "ground", "slot": 1, "image": PNG, "source": "image.saros_map"})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/underlay/set", "house": "home", "level": "ground", "slot": 4, "image": PNG})
    assert not (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/underlay/get", "house": "home"})
    assert (await client.receive_json())["result"] == {"levels": ["ground"], "slots": ["ground", "ground#1"]}
    await client.send_json_auto_id({"type": "homeslice/underlay/delete", "house": "home", "level": "ground", "slot": 1})
    await client.receive_json()
    await client.send_json_auto_id({"type": "homeslice/underlay/get", "house": "home", "level": "ground", "slot": 1})
    assert (await client.receive_json())["result"] is None

    reader = await hass_ws_client(hass, hass_read_only_access_token)
    await reader.send_json_auto_id({"type": "homeslice/underlay/get", "house": "home", "level": "ground"})
    assert (await reader.receive_json())["error"]["code"] == "unauthorized"

    await client.send_json_auto_id({"type": "homeslice/underlay/delete", "house": "home", "level": "ground"})
    await client.receive_json()
    await client.send_json_auto_id({"type": "homeslice/underlay/get", "house": "home"})
    assert (await client.receive_json())["result"] == {"levels": [], "slots": []}


def _glb(gltf: str) -> str:
    """A .glb with just its JSON part, as the editor uploads it (a data: URL)."""
    data = gltf.encode() + b" " * (-len(gltf) % 4)
    blob = b"glTF" + struct.pack("<II", 2, 20 + len(data)) + struct.pack("<I4s", len(data), b"JSON") + data
    return "data:model/gltf-binary;base64," + base64.b64encode(blob).decode()


GLB = _glb('{"asset":{"version":"2.0"}}')


async def test_uploads_are_kept_with_their_pictures_scaled_down(hass: HomeAssistant, setup, hass_ws_client) -> None:
    from .test_glbshrink import _glb as glb_with, _png

    blob = glb_with([_png(2048, 2048)], b"\0" * 12)
    client = await hass_ws_client(hass)
    data = "data:model/gltf-binary;base64," + base64.b64encode(blob).decode()
    await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "Big", "data": data})
    stored = (await client.receive_json())["result"]
    assert stored["original_bytes"] == len(blob) and stored["bytes"] < len(blob)
    # kept like that: nothing left to do afterwards
    assert await hass.data["homeslice"]["assets"].async_shrink_all() == 0


async def test_a_model_is_compared_at_several_details_before_it_is_kept(hass: HomeAssistant, setup, hass_ws_client, hass_client, tmp_path: Path) -> None:
    """An upload as a draft: previews at the details asked for (served, to compare), then kept
    with the one chosen, which later passes leave as it is; drafts aren't in backups."""
    from .test_glbsimplify import _glb as mesh_glb, _grid

    blob = mesh_glb(*_grid(120))  # 28 800 triangles
    client = await hass_ws_client(hass)
    data = "data:model/gltf-binary;base64," + base64.b64encode(blob).decode()
    await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "Chair", "data": data, "draft": True})
    draft = (await client.receive_json())["result"]
    assert draft["triangles"] == 28_800 and draft["bytes"] == len(blob) and draft["suggested"] == 10_000
    assert draft["url"] == f"/homeslice_assets/drafts/{draft['draft']}.glb"
    # not kept yet, and out of backups
    assert not list((tmp_path / "homeslice" / "assets" / "custom").iterdir())
    assert (tmp_path / ".cache" / "homeslice" / "drafts" / f"{draft['draft']}.glb").exists()
    sizes = {}
    for detail in (0, 5000, 1000):
        await client.send_json_auto_id({"type": "homeslice/assets/draft/preview", "draft": draft["draft"], "detail": detail})
        sizes[detail] = (await client.receive_json())["result"]
    assert sizes[0]["triangles"] == 28_800
    assert 500 < sizes[5000]["triangles"] <= 5000 and sizes[1000]["triangles"] <= 1000
    assert sizes[1000]["bytes"] < sizes[5000]["bytes"] < sizes[0]["bytes"]
    http = await hass_client()
    resp = await http.get(sizes[1000]["url"])
    assert resp.status == 200 and (await resp.read())[:4] == b"glTF"
    # too much detail asked for, or a draft that isn't one
    await client.send_json_auto_id({"type": "homeslice/assets/draft/preview", "draft": draft["draft"], "detail": 10_000_000})
    assert not (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/assets/draft/preview", "draft": "../custom_models", "detail": 0})
    assert "no longer waiting" in (await client.receive_json())["error"]["message"]

    await client.send_json_auto_id({"type": "homeslice/assets/draft/keep", "draft": draft["draft"], "detail": 5000})
    kept = (await client.receive_json())["result"]
    assert kept["name"] == "Chair" and kept["detail"] == 5000
    assert kept["triangles"] == sizes[5000]["triangles"] and kept["original_triangles"] == 28_800 and kept["original_bytes"] == len(blob)
    assert not list((tmp_path / ".cache" / "homeslice" / "drafts").iterdir())
    await client.send_json_auto_id({"type": "homeslice/assets/draft/keep", "draft": draft["draft"], "detail": 5000})
    assert not (await client.receive_json())["success"]
    # all detail kept, when asked for: nothing simplifies it afterwards
    await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "Fine", "data": data, "draft": True})
    fine = (await client.receive_json())["result"]
    await client.send_json_auto_id({"type": "homeslice/assets/draft/keep", "draft": fine["draft"], "detail": 0})
    assert (await client.receive_json())["result"]["triangles"] == 28_800
    assets = hass.data["homeslice"]["assets"]
    index = json.loads((tmp_path / "homeslice" / "custom_models.json").read_text())
    for meta in index.values():
        meta["shrunk"] = "an older way"
    (tmp_path / "homeslice" / "custom_models.json").write_text(json.dumps(index))
    await assets.async_shrink_all()
    await client.send_json_auto_id({"type": "homeslice/assets/custom"})
    assert sorted(m["triangles"] for m in (await client.receive_json())["result"]) == [sizes[5000]["triangles"], 28_800]
    # a draft left alone goes: thrown away, or at the next start
    await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "Maybe", "data": data, "draft": True})
    maybe = (await client.receive_json())["result"]
    await client.send_json_auto_id({"type": "homeslice/assets/draft/discard", "draft": maybe["draft"]})
    assert (await client.receive_json())["success"]
    assert not list((tmp_path / ".cache" / "homeslice" / "drafts").iterdir())
    await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "Later", "data": data, "draft": True})
    await client.receive_json()
    await hass.async_add_executor_job(assets.ensure_dirs)
    assert not list((tmp_path / ".cache" / "homeslice" / "drafts").iterdir())


async def test_custom_models_upload_list_delete(hass: HomeAssistant, setup, hass_ws_client, tmp_path: Path) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "Our sofa", "data": GLB})
    msg = await client.receive_json()
    assert msg["success"], msg
    asset_id = msg["result"]["id"]
    assert msg["result"]["url"] == f"/homeslice_assets/custom/{asset_id}.glb"
    assert (tmp_path / "homeslice" / "assets" / "custom" / f"{asset_id}.glb").read_bytes().startswith(b"glTF")
    # the names are kept outside the served folder
    assert not (tmp_path / "homeslice" / "assets" / "custom" / "index.json").exists()
    assert "Our sofa" in (tmp_path / "homeslice" / "custom_models.json").read_text()
    for bad in ("data:model/gltf-binary;base64,AAAA", _glb('{"images":[{"uri":"https://tracker.example/p.png"}]}')):
        await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "x", "data": bad})
        assert not (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/assets/custom"})
    assert [m["name"] for m in (await client.receive_json())["result"]] == ["Our sofa"]
    await client.send_json_auto_id({"type": "homeslice/assets/custom/delete", "asset": asset_id})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/assets/custom"})
    assert (await client.receive_json())["result"] == []


async def test_a_cut_off_model_is_refused(hass: HomeAssistant, setup, hass_ws_client) -> None:
    blob = base64.b64decode(GLB.split(",", 1)[1])
    client = await hass_ws_client(hass)
    cut = "data:model/gltf-binary;base64," + base64.b64encode(blob + b"\0" * 8).decode()
    await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "Half", "data": cut})
    assert "incomplete" in (await client.receive_json())["error"]["message"]


async def test_downloads_stay_out_of_backups(hass: HomeAssistant, setup, hass_client, tmp_path: Path) -> None:
    """Poly Haven files come back by themselves: they move to .cache, which backups leave out,
    and are still served where they were."""
    assets = hass.data["homeslice"]["assets"]
    old = tmp_path / "homeslice" / "assets" / "polyhaven" / "sofa_01"
    old.mkdir(parents=True)
    (old / "sofa_01_1k.gltf").write_text("{}")
    await hass.async_add_executor_job(assets.ensure_dirs)
    assert not old.exists()
    assert (tmp_path / ".cache" / "homeslice" / "polyhaven" / "sofa_01" / "sofa_01_1k.gltf").read_text() == "{}"
    client = await hass_client()
    resp = await client.get("/homeslice_assets/polyhaven/sofa_01/sofa_01_1k.gltf")
    assert resp.status == 200 and await resp.text() == "{}"


async def test_unused_downloads_go_after_a_week(hass: HomeAssistant, setup, hass_ws_client, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    import os

    from custom_components.homeslice import assets as assets_mod

    root = tmp_path / "homeslice" / "assets"
    assets = hass.data["homeslice"]["assets"]
    old = 1_000_000_000  # long ago: past the grace for fresh downloads
    for kind, asset_id in (("polyhaven", "sofa_01"), ("polyhaven", "chair_02"), ("textures", "red_brick"), ("textures", "slate"), ("textures", "fresh_one")):
        (assets.folder(kind) / asset_id).mkdir(parents=True)
        # fresh_one: downloaded a minute before the third sweep
        stamp = 2_000_000_000 + 8 * 24 * 3600 - 60 if asset_id == "fresh_one" else old
        os.utime(assets.folder(kind) / asset_id, (stamp, stamp))
    blob = base64.b64decode(GLB.split(",", 1)[1])
    used = (await assets.async_custom_store("Used", blob, {"source": "sketchfab"}))["id"]
    unused = (await assets.async_custom_store("Unused", blob, {"source": "sketchfab"}))["id"]
    own = (await assets.async_custom_store("Own upload", blob))["id"]
    for asset_id in (used, unused, own):
        os.utime(root / "custom" / f"{asset_id}.glb", (old, old))
    house = {
        "levels": [{"rooms": [{"furniture": [{"model": "polyhaven:sofa_01"}, {"model": f"custom:{used}"}]}]}],
        # a roof finish counts too
        "roof": {"finish": "polyhaven:slate"},
    }
    now = [2_000_000_000.0]
    monkeypatch.setattr(assets_mod.time, "time", lambda: now[0])
    # first seen unused: noted, nothing removed yet
    assert await assets.async_sweep([house]) == []
    now[0] += 6 * 24 * 3600
    # in use again in the meantime: its mark goes
    assert await assets.async_sweep([house, {"facade": "polyhaven:red_brick"}]) == []
    now[0] += 2 * 24 * 3600
    gone = await assets.async_sweep([house])
    assert sorted(a["id"] for a in gone) == sorted(["chair_02", unused])
    assert not (assets.folder("polyhaven") / "chair_02").exists() and not (root / "custom" / f"{unused}.glb").exists()
    for kept in (assets.folder("polyhaven") / "sofa_01", assets.folder("textures") / "slate", assets.folder("textures") / "fresh_one", assets.folder("textures") / "red_brick", root / "custom" / f"{used}.glb", root / "custom" / f"{own}.glb"):
        assert kept.exists(), kept
    now[0] += 8 * 24 * 3600
    # red_brick a week after it was last used; fresh_one only noted (its first sweep)
    assert [a["id"] for a in await assets.async_sweep([house])] == ["red_brick"]


async def test_sketchfab_token_search_and_fetch(hass: HomeAssistant, setup, hass_ws_client, aioclient_mock, hass_read_only_access_token, tmp_path: Path) -> None:
    api = "https://api.sketchfab.com/v3"
    files = "https://sketchfab-prod-media.s3.amazonaws.com/archives/sofa.glb"
    aioclient_mock.get(f"{api}/me", json={"username": "someone"})
    aioclient_mock.get(
        f"{api}/search",
        json={"results": [{"uid": "abc123", "name": "Sofa", "user": {"displayName": "Ann"}, "license": {"uid": "x", "label": "CC Attribution-NonCommercial"}, "archives": {"glb": {"size": 1000}}, "thumbnails": {"images": [{"url": "https://t/1.jpg", "width": 256}]}}], "cursors": {"next": None}},
    )
    aioclient_mock.get(f"{api}/models/abc123", json={"name": "Sofa", "user": {"displayName": "Ann", "profileUrl": "https://sketchfab.com/ann"}, "license": {"slug": "by-nc", "label": "CC Attribution-NonCommercial", "url": "https://cc/by-nc"}, "viewerUrl": "https://sketchfab.com/3d-models/sofa-abc123"})
    aioclient_mock.get(f"{api}/models/abc123/download", json={"glb": {"url": files, "size": 100}})
    aioclient_mock.get(files, content=base64.b64decode(GLB.split(",", 1)[1]))
    # a paid model this account hasn't bought: the download API refuses
    aioclient_mock.get(f"{api}/models/paid1/download", status=403)
    aioclient_mock.get(f"{api}/models/paid1", json={"name": "Paid", "license": {}})

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/sketchfab/search", "query": "sofa"})
    assert (await client.receive_json())["error"]["message"] == "Add a Sketchfab API token first"
    await client.send_json_auto_id({"type": "homeslice/sketchfab/token", "token": "secret-token"})
    assert (await client.receive_json())["result"] == {"configured": True, "username": "someone"}
    # the token goes to Sketchfab's API only, never back to a browser
    await client.send_json_auto_id({"type": "homeslice/sketchfab"})
    assert "secret-token" not in json.dumps(await client.receive_json())
    await client.send_json_auto_id({"type": "homeslice/sketchfab/search", "query": "sofa"})
    found = (await client.receive_json())["result"]["results"]
    assert found[0]["uid"] == "abc123" and found[0]["licence"]["slug"] == "by-nc" and found[0]["author"] == "Ann"

    await client.send_json_auto_id({"type": "homeslice/sketchfab/fetch", "uid": "abc123"})
    stored = (await client.receive_json())["result"]
    assert stored["source"] == "sketchfab" and stored["author"] == "Ann" and stored["licence"]["slug"] == "by-nc" and stored["shareable"]
    # served by Home Assistant (its Sketchfab page is kept apart)
    assert stored["url"] == f"/homeslice_assets/custom/{stored['id']}.glb" and stored["page"].startswith("https://sketchfab.com/")
    assert (tmp_path / "homeslice" / "assets" / "custom" / f"{stored['id']}.glb").read_bytes().startswith(b"glTF")
    file_calls = [c for c in aioclient_mock.mock_calls if str(c[1]).startswith(files)]
    assert file_calls and not (file_calls[0][3] or {}).get("Authorization")
    await client.send_json_auto_id({"type": "homeslice/sketchfab/fetch", "uid": "paid1"})
    assert "does not let this account" in (await client.receive_json())["error"]["message"]

    # admins only
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    await reader.send_json_auto_id({"type": "homeslice/sketchfab/search", "query": "sofa"})
    assert (await reader.receive_json())["error"]["code"] == "unauthorized"

    # stored cut off (an earlier download read only its first part): downloaded again at start,
    # under the same id (houses use it)
    path = tmp_path / "homeslice" / "assets" / "custom" / f"{stored['id']}.glb"
    whole = path.read_bytes()
    path.write_bytes(whole[: len(whole) // 2])
    assets = hass.data["homeslice"]["assets"]
    assert [a for a, _ in await hass.async_add_executor_job(assets.incomplete)] == [stored["id"]]
    assert await hass.data["homeslice"]["sketchfab"].async_repair() == 1
    assert path.read_bytes() == whole
    assert await hass.data["homeslice"]["sketchfab"].async_repair() == 0

    # as a draft first (to choose its detail): kept with its author and licence
    await client.send_json_auto_id({"type": "homeslice/sketchfab/fetch", "uid": "abc123", "draft": True})
    draft = (await client.receive_json())["result"]
    assert draft["name"] == "Sofa" and draft["url"].startswith("/homeslice_assets/drafts/")
    await client.send_json_auto_id({"type": "homeslice/assets/draft/keep", "draft": draft["draft"], "detail": 0})
    kept = (await client.receive_json())["result"]
    assert kept["source"] == "sketchfab" and kept["author"] == "Ann" and kept["uid"] == "abc123" and kept["detail"] == 0


async def test_polyhaven_models_are_downloaded_once(hass: HomeAssistant, setup, hass_ws_client, aioclient_mock, tmp_path: Path) -> None:
    aioclient_mock.get(
        "https://api.polyhaven.com/files/Sofa_01",
        json={"gltf": {"1k": {"gltf": {"url": "https://dl.polyhaven.org/m/Sofa_01_1k.gltf", "size": 10, "include": {
            "Sofa_01.bin": {"url": "https://dl.polyhaven.org/m/Sofa_01.bin", "size": 3},
            "textures/Sofa_01_diff_1k.jpg": {"url": "https://dl.polyhaven.org/m/diff.jpg", "size": 3},
        }}}}},
    )
    aioclient_mock.get("https://dl.polyhaven.org/m/Sofa_01_1k.gltf", text="{}")
    aioclient_mock.get("https://dl.polyhaven.org/m/Sofa_01.bin", text="bin")
    aioclient_mock.get("https://dl.polyhaven.org/m/diff.jpg", text="jpg")
    client = await hass_ws_client(hass)
    for _ in range(2):
        await client.send_json_auto_id({"type": "homeslice/assets/polyhaven/fetch", "asset": "Sofa_01"})
        msg = await client.receive_json()
        assert msg["result"] == {"url": "/homeslice_assets/polyhaven/Sofa_01/Sofa_01_1k.gltf"}, msg
    folder = tmp_path / ".cache" / "homeslice" / "polyhaven" / "Sofa_01"
    assert (folder / "textures" / "Sofa_01_diff_1k.jpg").read_text() == "jpg"
    assert aioclient_mock.call_count == 4  # once: the file list and three files
    assert all(dict(call[3] or {}).get("User-Agent", "").startswith("Homeslice") for call in aioclient_mock.mock_calls)
    await client.send_json_auto_id({"type": "homeslice/assets/polyhaven/fetch", "asset": "../etc"})
    assert not (await client.receive_json())["success"]


@pytest.mark.parametrize(
    ("include", "gltf"),
    [
        ({"page.html": {"url": "https://dl.polyhaven.org/m/page.html", "size": 3}}, "{}"),  # served from HA's address
        ({}, '{"images":[{"uri":"https://elsewhere.example/t.jpg"}]}'),
    ],
)
async def test_polyhaven_models_with_odd_files_are_refused(hass: HomeAssistant, setup, hass_ws_client, aioclient_mock, tmp_path: Path, include, gltf) -> None:
    aioclient_mock.get(
        "https://api.polyhaven.com/files/Odd",
        json={"gltf": {"1k": {"gltf": {"url": "https://dl.polyhaven.org/m/Odd_1k.gltf", "size": 10, "include": include}}}},
    )
    aioclient_mock.get("https://dl.polyhaven.org/m/Odd_1k.gltf", text=gltf)
    aioclient_mock.get("https://dl.polyhaven.org/m/page.html", text="<script>")
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/assets/polyhaven/fetch", "asset": "Odd"})
    assert not (await client.receive_json())["success"]
    assert not (tmp_path / ".cache" / "homeslice" / "polyhaven" / "Odd").exists()


async def test_old_custom_index_moves_out_of_the_served_folder(hass: HomeAssistant, tmp_path: Path, monkeypatch) -> None:
    from custom_components.homeslice.assets import Assets

    monkeypatch.setattr("custom_components.homeslice.assets.MODEL_DIR", str(tmp_path / "homeslice"))
    assets = Assets(hass)
    (assets.root / "custom").mkdir(parents=True)
    (assets.root / "custom" / "index.json").write_text('{"abc": {"name": "Old", "bytes": 1}}')
    await hass.async_add_executor_job(assets.ensure_dirs)
    assert not (assets.root / "custom" / "index.json").exists()
    assert [m["name"] for m in await assets.async_custom_list()] == ["Old"]


async def test_polyhaven_textures_catalog_and_download(hass: HomeAssistant, setup, hass_ws_client, aioclient_mock, tmp_path: Path) -> None:
    aioclient_mock.get(
        "https://api.polyhaven.com/assets?t=textures",
        json={
            "wood_floor": {"name": "Wood Floor", "categories": ["wood", "floor", "indoor"], "dimensions": [2000, 2000], "download_count": 9},
            "red_brick": {"name": "Red Brick", "categories": ["brick", "wall", "outdoor"], "dimensions": [3000, 3000], "download_count": 5},
            "aerial_road": {"name": "Road", "categories": ["floor", "road", "aerial"], "dimensions": [30000, 30000], "download_count": 7},
            "brown_leather": {"name": "Brown Leather", "categories": ["leather", "fabric"], "dimensions": [300, 300], "download_count": 3},
        },
    )
    aioclient_mock.get(
        "https://api.polyhaven.com/files/wood_floor",
        json={"Diffuse": {"1k": {"jpg": {"url": "https://dl.polyhaven.org/file/wood_floor_diff_1k.jpg", "size": 10}}}},
    )
    aioclient_mock.get("https://dl.polyhaven.org/file/wood_floor_diff_1k.jpg", content=b"\xff\xd8\xff\xe0jpeg")
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/assets/textures"})
    result = (await client.receive_json())["result"]
    assert [t["id"] for t in result] == ["wood_floor", "red_brick", "brown_leather"]
    assert result[2]["on"] == []  # for furniture, not for a floor or a wall
    assert result[0]["on"] == ["floor"] and result[1]["on"] == ["wall"] and result[1]["size"] == [3.0, 3.0]
    for _ in range(2):
        await client.send_json_auto_id({"type": "homeslice/assets/textures/fetch", "asset": "wood_floor"})
        msg = await client.receive_json()
        assert msg["result"] == {"url": "/homeslice_assets/textures/wood_floor/wood_floor_diff_1k.jpg", "size": [2.0, 2.0]}, msg
    folder = tmp_path / ".cache" / "homeslice" / "textures" / "wood_floor"
    assert (folder / "wood_floor_diff_1k.jpg").read_bytes().startswith(b"\xff\xd8")
    assert aioclient_mock.call_count == 3  # the catalogue once, the file list and the image once
    await client.send_json_auto_id({"type": "homeslice/assets/textures/fetch", "asset": "../etc"})
    assert not (await client.receive_json())["success"]


def test_texture_refs() -> None:
    from custom_components.homeslice.assets import texture_refs

    model = {"facade": "polyhaven:red_brick", "roof": {"finish": "polyhaven:slate"}, "levels": [{"rooms": [{"floor": "polyhaven:wood_floor", "wall": "paint_white", "wall_sides": {"north": "polyhaven:../x", "east": "polyhaven:plaster"}, "furniture": [{"model": "polyhaven:sofa_01"}]}]}]}
    assert texture_refs(model) == {"red_brick", "wood_floor", "plaster", "slate"}


async def test_polyhaven_catalog_keeps_home_categories(hass: HomeAssistant, setup, hass_ws_client, aioclient_mock) -> None:
    aioclient_mock.get(
        "https://api.polyhaven.com/assets?t=models",
        json={
            "Sofa_01": {"name": "Sofa 01", "categories": ["furniture", "seating"], "dimensions": [1571, 658, 796], "download_count": 5},
            "rock_01": {"name": "Rock", "categories": ["rocks"], "download_count": 7},
            "boat_01": {"name": "Boat", "categories": ["ships"], "download_count": 9},
        },
    )
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/assets/polyhaven"})
    result = (await client.receive_json())["result"]
    assert sorted(i["id"] for i in result) == ["Sofa_01", "rock_01"]
    assert next(i for i in result if i["id"] == "Sofa_01")["dimensions"] == [1.571, 0.658, 0.796]


# ----- for AI assistants -----

VALID_YAML = HOUSE_YAML


async def test_guide_lists_floors_areas_and_the_catalogue(hass: HomeAssistant, setup, hass_ws_client) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/guide", "house": "home"})
    guide = (await client.receive_json())["result"]["guide"]
    assert "Writing a Homeslice house" in guide
    assert "area_id: living_room" in guide  # this Home Assistant's area
    assert "modern:wardrobe_sliding" in guide  # the catalogue
    assert "## Current house `home`" in guide


async def test_validate_says_what_the_editor_says(hass: HomeAssistant, setup, hass_ws_client) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/validate", "model": VALID_YAML})
    assert (await client.receive_json())["result"] == {"valid": True, "issues": []}
    broken = VALID_YAML + "    openings: [{ room: kitchen, side: south, at: 1, width: 1 }]\n"
    await client.send_json_auto_id({"type": "homeslice/validate", "model": broken})
    result = (await client.receive_json())["result"]
    assert not result["valid"]
    assert result["issues"][0]["message"].startswith('Unknown room "kitchen"')


async def test_saving_keeps_the_previous_version(hass: HomeAssistant, setup, hass_ws_client) -> None:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": model(area="kitchen")})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/houses"})
    house = (await client.receive_json())["result"][0]
    assert house["source"] == "api" and house["previous"]["source"] == "file:home.yaml"
    await client.send_json_auto_id({"type": "homeslice/model/restore", "house": "home"})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/model", "house": "home"})
    assert (await client.receive_json())["result"]["levels"][0]["rooms"][0]["area_id"] == "living_room"
    # a broken house is refused with the editor's messages
    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": {**model(), "levels": [{"rooms": []}]}})
    msg = await client.receive_json()
    assert not msg["success"] and "Every level needs an id." in msg["error"]["message"]


async def test_named_versions_kept_compared_and_backed_up(hass: HomeAssistant, setup, hass_ws_client, hass_read_only_access_token) -> None:
    import io
    import zipfile

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/versions/keep", "house": "home", "name": "  Before the renovation  "})
    first = (await client.receive_json())["result"]["id"]
    # the house changes; the version keeps it as it was, saves and restores keep the versions
    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": model(area="kitchen")})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/versions/keep", "house": "home", "name": "Kitchen"})
    second = (await client.receive_json())["result"]["id"]
    await client.send_json_auto_id({"type": "homeslice/model/restore", "house": "home"})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/versions", "house": "home"})
    listed = (await client.receive_json())["result"]["versions"]
    assert [(v["id"], v["name"]) for v in listed] == [(second, "Kitchen"), (first, "Before the renovation")]
    await client.send_json_auto_id({"type": "homeslice/versions/get", "house": "home", "version": first})
    assert (await client.receive_json())["result"]["model"]["levels"][0]["rooms"][0]["area_id"] == "living_room"
    await client.send_json_auto_id({"type": "homeslice/versions/get", "house": "home", "version": second})
    assert (await client.receive_json())["result"]["model"]["levels"][0]["rooms"][0]["area_id"] == "kitchen"

    # in a backup, and back after the house lost them
    await client.send_json_auto_id({"type": "homeslice/backup"})
    data = (await client.receive_json())["result"]["data"]
    assert "versions/home.json" in zipfile.ZipFile(io.BytesIO(base64.b64decode(data.split(",", 1)[1]))).namelist()
    for v in (first, second):
        await client.send_json_auto_id({"type": "homeslice/versions/delete", "house": "home", "version": v})
        assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/versions/delete", "house": "home", "version": first})
    assert (await client.receive_json())["error"]["code"] == "not_found"
    await client.send_json_auto_id({"type": "homeslice/backup/restore", "data": data})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/versions", "house": "home"})
    assert [v["name"] for v in (await client.receive_json())["result"]["versions"]] == ["Kitchen", "Before the renovation"]
    # restoring again doesn't double them
    await client.send_json_auto_id({"type": "homeslice/backup/restore", "data": data})
    await client.receive_json()
    await client.send_json_auto_id({"type": "homeslice/versions", "house": "home"})
    assert len((await client.receive_json())["result"]["versions"]) == 2

    # others may look, only admins keep or forget
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    await reader.send_json_auto_id({"type": "homeslice/versions", "house": "home"})
    assert len((await reader.receive_json())["result"]["versions"]) == 2
    await reader.send_json_auto_id({"type": "homeslice/versions/keep", "house": "home", "name": "Mine"})
    assert not (await reader.receive_json())["success"]


async def test_llm_api_tools(hass: HomeAssistant, setup, hass_admin_user) -> None:
    from homeassistant.core import Context
    from homeassistant.helpers import llm

    from custom_components.homeslice.llm import HomesliceAPI

    context = llm.LLMContext(platform="test", context=Context(user_id=hass_admin_user.id), language="en", assistant="conversation", device_id=None)
    assert "homeslice" in {a.id for a in llm.async_get_apis(hass)}
    api = await HomesliceAPI(hass=hass, id="homeslice", name="Homeslice").async_get_api_instance(context)
    names = [t.name for t in api.tools]
    assert names == ["homeslice__get_guide", "homeslice__get_house", "homeslice__validate_house", "homeslice__save_house"]
    tools = {t.name: t for t in api.tools}
    # (APIInstance.async_call_tool needs the conversation integration; call the tools themselves)
    async def call(name: str, args: dict) -> dict:
        result = await tools[name].async_call(hass, llm.ToolInput(name, args), context)
        return result.data if isinstance(result, llm.ToolResult) else result

    result = await call("homeslice__validate_house", {"yaml": "schema: 2\nlevels: []"})
    assert result["valid"] is False and "at least one level" in result["issues"]
    saved = await call("homeslice__save_house", {"yaml": VALID_YAML.replace("living_room", "kitchen")})
    assert saved["saved"] is True and saved["house"] == "home"
    store = hass.data[DOMAIN]["store"]
    assert store.houses["home"]["source"] == "assistant:test"
    got = await call("homeslice__get_house", {})
    assert "area_id: kitchen" in got["yaml"]


async def test_http_api(hass: HomeAssistant, setup, hass_client) -> None:
    client = await hass_client()
    resp = await client.get("/api/homeslice/guide")
    assert resp.status == 200 and "Home Assistant context" in await resp.text()
    resp = await client.post("/api/homeslice/validate", data="schema: 2\nlevels: [{id: g}]")
    body = await resp.json()
    assert body["valid"] is False and body["issues"][0]["path"] == "levels.g"
    resp = await client.put("/api/homeslice/houses/home", data=VALID_YAML.replace("living_room", "kitchen"))
    assert resp.status == 200 and (await resp.json())["saved"]
    resp = await client.get("/api/homeslice/houses/home")
    assert "area_id: kitchen" in await resp.text()
    resp = await client.post("/api/homeslice/houses/home/restore")
    assert resp.status == 200
    resp = await client.get("/api/homeslice/houses/home")
    assert "area_id: living_room" in await resp.text()


async def test_show_action_reaches_cards_by_name_or_id(hass: HomeAssistant, setup, hass_ws_client, hass_read_only_access_token) -> None:
    import voluptuous as vol
    from homeassistant.exceptions import ServiceValidationError

    area = ar.async_get(hass).async_create("Snug", aliases={"lounge"})
    # wall tablets often log in as a plain user
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id({"type": "homeslice/show/subscribe"})
    assert (await client.receive_json())["success"]

    await hass.services.async_call(DOMAIN, "show", {"area": "the lounge", "seconds": 20}, blocking=True)
    event = await client.receive_json()
    assert event["event"] == {"area_id": area.id, "seconds": 20}

    await hass.services.async_call(DOMAIN, "show", {"entity_id": "camera.door"}, blocking=True)
    assert (await client.receive_json())["event"] == {"entity_id": "camera.door"}

    # in a mode and a look, at a place or where the card is
    await hass.services.async_call(DOMAIN, "show", {"area": "snug", "mode": "plan", "look": "night"}, blocking=True)
    assert (await client.receive_json())["event"] == {"area_id": area.id, "mode": "plan", "look": "night"}
    await hass.services.async_call(DOMAIN, "show", {"look": "blueprint"}, blocking=True)
    assert (await client.receive_json())["event"] == {"look": "blueprint"}
    # with the room's panel, and back to the start view
    await hass.services.async_call(DOMAIN, "show", {"area": "snug", "panel": True}, blocking=True)
    assert (await client.receive_json())["event"] == {"area_id": area.id, "panel": True}
    # only the room, without the rest of the house
    await hass.services.async_call(DOMAIN, "show", {"area": "snug", "isolate": True, "panel": False}, blocking=True)
    assert (await client.receive_json())["event"] == {"area_id": area.id, "isolate": True}
    await hass.services.async_call(DOMAIN, "show", {"popup": "cameras", "seconds": 60}, blocking=True)
    assert (await client.receive_json())["event"] == {"popup": "cameras", "seconds": 60}
    await hass.services.async_call(DOMAIN, "home", {}, blocking=True)
    assert (await client.receive_json())["event"] == {"home": True}
    # for one card, or some
    await hass.services.async_call(DOMAIN, "show", {"area": "snug", "card": "hall_tablet"}, blocking=True)
    assert (await client.receive_json())["event"] == {"area_id": area.id, "card": ["hall_tablet"]}
    await hass.services.async_call(DOMAIN, "home", {"card": ["hall_tablet", "kitchen"]}, blocking=True)
    assert (await client.receive_json())["event"] == {"home": True, "card": ["hall_tablet", "kitchen"]}
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "show", {"card": "hall_tablet"}, blocking=True)
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "show", {"panel": True}, blocking=True)
    with pytest.raises(vol.Invalid):
        await hass.services.async_call(DOMAIN, "show", {"look": "pink"}, blocking=True)

    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "show", {"area": "attic"}, blocking=True)
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "show", {}, blocking=True)


async def test_announce_shows_on_cards_and_speaks_in_the_area(hass: HomeAssistant, setup, hass_ws_client) -> None:
    from homeassistant.core import ServiceCall
    from homeassistant.helpers import entity_registry as er

    kitchen = ar.async_get(hass).async_create("Kitchen")
    entities = er.async_get(hass)
    speaker = entities.async_get_or_create("media_player", "test", "kitchen_speaker")
    entities.async_update_entity(speaker.entity_id, area_id=kitchen.id)
    entities.async_get_or_create("media_player", "test", "living_tv")
    hass.states.async_set("tts.engine", "unknown")
    spoken: list[ServiceCall] = []

    async def speak(call: ServiceCall) -> None:
        spoken.append(call)

    hass.services.async_register("tts", "speak", speak)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/show/subscribe"})
    assert (await client.receive_json())["success"]

    await hass.services.async_call(DOMAIN, "announce", {"message": "Dinner is ready", "area": "kitchen"}, blocking=True)
    assert (await client.receive_json())["event"] == {"area_id": kitchen.id, "message": "Dinner is ready"}
    await hass.async_block_till_done()
    assert len(spoken) == 1
    assert spoken[0].data["media_player_entity_id"] == [speaker.entity_id]
    assert spoken[0].data["message"] == "Dinner is ready"

    # the whole house: only shown, nobody named to speak
    await hass.services.async_call(DOMAIN, "announce", {"message": "Storm coming", "seconds": 60}, blocking=True)
    assert (await client.receive_json())["event"] == {"message": "Storm coming", "seconds": 60}
    await hass.async_block_till_done()
    assert len(spoken) == 1

    # on one card, on a speaker named as it is
    await hass.services.async_call(DOMAIN, "announce", {"message": "Hello", "area": "kitchen", "card": "hall_tablet", "media_player": "media_player.test_living_tv"}, blocking=True)
    assert (await client.receive_json())["event"] == {"area_id": kitchen.id, "card": ["hall_tablet"], "message": "Hello"}
    await hass.async_block_till_done()
    assert spoken[1].data["media_player_entity_id"] == ["media_player.test_living_tv"]


async def test_backup_round_trip_keeps_ids(hass: HomeAssistant, setup, hass_ws_client, tmp_path: Path) -> None:
    import io
    import zipfile

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/assets/custom/upload", "name": "Chair", "data": GLB})
    uploaded = (await client.receive_json())["result"]
    await client.send_json_auto_id({"type": "homeslice/assets/photo/upload", "name": "Valve.png", "data": PNG})
    photo = (await client.receive_json())["result"]
    m = model()
    m["levels"][0]["rooms"][0]["furniture"] = [{"type": "chair", "at": [1, 1], "model": f"custom:{uploaded['id']}", "info": {"photos": [photo["file"]]}}]
    await client.send_json_auto_id({"type": "homeslice/model/save", "house": "home", "model": m})
    assert (await client.receive_json())["success"]
    # two backdrops of a level: the floor plan and a robot's map
    for slot in (0, 1):
        await client.send_json_auto_id({"type": "homeslice/underlay/set", "house": "home", "level": "ground", "slot": slot, "image": PNG})
        assert (await client.receive_json())["success"]

    await client.send_json_auto_id({"type": "homeslice/backup"})
    backup = (await client.receive_json())["result"]
    blob = base64.b64decode(backup["data"].split(",", 1)[1])
    names = zipfile.ZipFile(io.BytesIO(blob)).namelist()
    assert {"manifest.json", "houses/home.json", "models/index.json", f"models/{uploaded['id']}.glb", f"photos/{photo['file']}"} <= set(names)

    # gone, then back with the same ids and file names
    await client.send_json_auto_id({"type": "homeslice/assets/custom/delete", "asset": uploaded["id"]})
    await client.receive_json()
    kept = tmp_path / "homeslice" / "assets" / "photos" / photo["file"]
    kept.unlink()
    await client.send_json_auto_id({"type": "homeslice/backup/restore", "data": backup["data"]})
    result = (await client.receive_json())["result"]
    assert result == {"houses": ["home"], "plans": 2, "models": 1, "photos": 1}
    assert kept.exists()
    await client.send_json_auto_id({"type": "homeslice/assets/custom"})
    assert [x["id"] for x in (await client.receive_json())["result"]] == [uploaded["id"]]


async def test_large_uploads_and_backups_leave_the_event_loop_alone(hass: HomeAssistant, setup, hass_ws_client, aioclient_mock, monkeypatch) -> None:
    """Pictures, models and zips of many megabytes are encoded, decoded and read in a thread."""
    import threading
    from types import SimpleNamespace

    from custom_components.homeslice import assets, backup, start, websocket

    loop = threading.get_ident()
    seen: list[str] = []

    def threaded(module, name: str, *functions: str) -> None:
        """The module's functions (or those of a module it uses) note where they run."""

        def watched(label: str, real):
            def run(*args, **kwargs):
                seen.append(label)
                assert threading.get_ident() != loop, f"{label} on the event loop"
                return real(*args, **kwargs)

            return run

        real = getattr(module, name)
        label = f"{module.__name__.rsplit('.', 1)[-1]}.{name}"
        monkeypatch.setattr(module, name, SimpleNamespace(**{**vars(real), **{f: watched(f"{label}.{f}", getattr(real, f)) for f in functions}}) if functions else watched(label, real))

    for module in (assets, start, websocket):
        threaded(module, "base64", "b64encode", "b64decode")
    threaded(backup, "json", "loads", "dumps")
    threaded(assets, "check_links")
    threaded(assets, "triangle_count")

    client = await hass_ws_client(hass)

    async def ws(**msg):
        await client.send_json_auto_id(msg)
        answer = await client.receive_json()
        assert answer["success"], answer
        return answer["result"]

    await ws(type="homeslice/assets/custom/upload", name="Chair", data=GLB)
    draft = await ws(type="homeslice/assets/custom/upload", name="Chair", data=GLB, draft=True)
    await ws(type="homeslice/assets/draft/preview", draft=draft["draft"], detail=0)
    await ws(type="homeslice/assets/photo/upload", name="Valve.png", data=PNG)
    await ws(type="homeslice/underlay/set", house="home", level="ground", image=PNG)
    copy = await ws(type="homeslice/backup")
    assert (await ws(type="homeslice/backup/restore", data=copy["data"]))["plans"] == 1

    aioclient_mock.get("https://api.sketchfab.com/v3/me", json={"username": "someone"})
    aioclient_mock.get("https://api.sketchfab.com/v3/models/abc123", json={"name": "Sofa", "license": {"slug": "by"}})
    aioclient_mock.get("https://api.sketchfab.com/v3/models/abc123/download", json={"glb": {"url": "https://sketchfab-prod-media.s3.amazonaws.com/sofa.glb", "size": 100}})
    aioclient_mock.get("https://sketchfab-prod-media.s3.amazonaws.com/sofa.glb", content=base64.b64decode(GLB.split(",", 1)[1]))
    await ws(type="homeslice/sketchfab/token", token="secret-token")
    before = seen.count("assets.check_links")
    await ws(type="homeslice/sketchfab/fetch", uid="abc123")
    assert seen.count("assets.check_links") > before

    class Pictures(dict):
        def __repr__(self) -> str:
            seen.append("state")
            assert threading.get_ident() != loop, "the start screen's state on the event loop"
            return "{}"

    await hass.data[DOMAIN]["start"].async_set_state(Pictures())
    assert {"assets.base64.b64decode", "websocket.base64.b64encode", "websocket.base64.b64decode", "backup.json.loads", "backup.json.dumps", "assets.triangle_count", "state"} <= set(seen)


@pytest.mark.parametrize("name", ["../evil.json", "houses/../../x.json", "scripts/run.sh"])
async def test_backup_with_odd_files_is_refused(hass: HomeAssistant, setup, hass_ws_client, name: str) -> None:
    import io
    import zipfile

    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("manifest.json", '{"format": "homeslice-backup", "version": 1}')
        z.writestr(name, "x")
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/backup/restore", "data": base64.b64encode(out.getvalue()).decode()})
    reply = await client.receive_json()
    assert not reply["success"] and reply["error"]["code"] == "invalid_backup"


async def test_backup_is_admin_only(hass: HomeAssistant, setup, hass_ws_client, hass_read_only_access_token) -> None:
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id({"type": "homeslice/backup"})
    assert not (await client.receive_json())["success"]


async def test_start_screen_kept_and_a_robot_map_caught_live(hass: HomeAssistant, setup, hass_ws_client, hass_read_only_access_token, monkeypatch: pytest.MonkeyPatch) -> None:
    from homeassistant.components.image import Image
    from homeassistant.helpers import device_registry as dr, entity_registry as er

    client = await hass_ws_client(hass)
    # the start screen as it was left: back as it was (after the user went elsewhere)
    await client.send_json_auto_id({"type": "homeslice/start/set", "state": {"name": "Home", "open": "robot"}})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/start"})
    assert (await client.receive_json())["result"]["state"] == {"name": "Home", "open": "robot"}

    # a robot with a map that shows only while it works
    robo = MockConfigEntry(domain="roborock")
    robo.add_to_hass(hass)
    device = dr.async_get(hass).async_get_or_create(config_entry_id=robo.entry_id, identifiers={("roborock", "q10")}, name="Q10")
    reg = er.async_get(hass)
    reg.async_get_or_create("vacuum", "roborock", "q10", device_id=device.id, suggested_object_id="q10")
    reg.async_get_or_create("image", "roborock", "q10_map", device_id=device.id, suggested_object_id="q10_map")
    hass.states.async_set("vacuum.q10", "docked")
    hass.states.async_set("image.q10_map", "unknown")
    pictures = iter([b"\x89PNG first", b"\x89PNG second", b"\x89PNG last"])

    async def fake_get_image(hass: HomeAssistant, entity_id: str, timeout: int = 10) -> Image:
        assert entity_id == "image.q10_map"
        return Image("image/png", next(pictures))

    monkeypatch.setattr("homeassistant.components.image.async_get_image", fake_get_image)
    await client.send_json_auto_id({"type": "homeslice/start/watch", "floor": "first_floor", "map": "image.q10_map"})
    got = (await client.receive_json())["result"]
    assert got["watches"]["first_floor"]["robot"] == "vacuum.q10" and "first_floor" not in got["captures"]
    # it sets off: its map shows and grows; each new picture is kept (a moment after it changes)
    hass.states.async_set("vacuum.q10", "cleaning")
    hass.states.async_set("image.q10_map", "2026-11-02T10:00:00")
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=6))
    await hass.async_block_till_done()
    await client.send_json_auto_id({"type": "homeslice/start"})
    got = (await client.receive_json())["result"]
    assert got["captures"]["first_floor"]["data"] == "data:image/png;base64," + base64.b64encode(b"\x89PNG first").decode() and not got["captures"]["first_floor"]["done"]
    # home again: its last picture is the floor's map; the watch ends, the map going away changes nothing
    hass.states.async_set("vacuum.q10", "docked")
    await hass.async_block_till_done()
    hass.states.async_set("image.q10_map", "unknown")
    await client.send_json_auto_id({"type": "homeslice/start"})
    got = (await client.receive_json())["result"]
    assert got["watches"] == {} and got["captures"]["first_floor"]["done"]
    assert base64.b64decode(got["captures"]["first_floor"]["data"].split(",", 1)[1]) == b"\x89PNG second"
    # admins only; the house made: all of it goes
    viewer = await hass_ws_client(hass, hass_read_only_access_token)
    await viewer.send_json_auto_id({"type": "homeslice/start"})
    assert not (await viewer.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/start/clear"})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id({"type": "homeslice/start"})
    assert (await client.receive_json())["result"] == {"state": None, "captures": {}, "watches": {}}


async def test_llm_platform_offers_the_tools_to_the_home_assistant_api(hass: HomeAssistant, setup, hass_admin_user, caplog: pytest.LogCaptureFixture) -> None:
    """Home Assistant 2026.8+ loads every integration's llm.py as an LLM tools platform (#68)."""
    from homeassistant.components import llm as llm_component
    from homeassistant.core import Context
    from homeassistant.helpers import llm
    from homeassistant.setup import async_setup_component

    from custom_components.homeslice.llm import API_PROMPT

    assert await async_setup_component(hass, "llm", {})
    context = llm.LLMContext(platform="test", context=Context(user_id=hass_admin_user.id), language="en", assistant="conversation", device_id=None)
    # "Device control" runs devices: no Homeslice tools there
    assist = await llm_component.async_get_tools(hass, context, llm.LLM_API_ASSIST)
    assert not [t for t in assist.tools if t.integration == DOMAIN]
    # the admins' "Home Assistant" API (2026.11+) gets the tools and the prompt
    offered = await llm_component.async_get_tools(hass, context, "homeassistant")
    ours = [t for t in offered.tools if t.integration == DOMAIN]
    assert [t.name for t in ours] == ["homeslice__get_guide", "homeslice__get_house", "homeslice__validate_house", "homeslice__save_house"]
    assert API_PROMPT in offered.prompt
    # the same objects as in the Homeslice API, so Core's merged APIs list each tool once
    api = await llm.async_get_api(hass, "homeslice", context)
    assert all(a is b for a, b in zip(api.tools, ours, strict=True))
    assert "Error getting tools from LLM platform homeslice" not in caplog.text
    assert "not prefixed" not in caplog.text
    # an unloaded Homeslice offers nothing, like its own API, which goes away
    assert await hass.config_entries.async_unload(setup.entry_id)
    offered = await llm_component.async_get_tools(hass, context, "homeassistant")
    assert not [t for t in offered.tools if t.integration == DOMAIN]
    assert "homeslice" not in {a.id for a in llm.async_get_apis(hass)}


async def test_guide_is_not_read_on_the_event_loop(hass: HomeAssistant, setup, hass_ws_client, monkeypatch: pytest.MonkeyPatch) -> None:
    """guide.md is read once, in the executor at setup; serving the guide reads no file (#68)."""
    reads: list[Path] = []
    read_text = Path.read_text
    monkeypatch.setattr(Path, "read_text", lambda self, *a, **k: reads.append(self) or read_text(self, *a, **k))
    client = await hass_ws_client(hass)
    for _ in range(2):
        await client.send_json_auto_id({"type": "homeslice/guide"})
        assert "Home Assistant context" in (await client.receive_json())["result"]["guide"]
    assert not [p for p in reads if p.name == "guide.md"]


async def test_llm_tools_return_tool_results_with_annotations(hass: HomeAssistant, setup, hass_admin_user, hass_read_only_user) -> None:
    """ToolResult (plain dicts stop working after HA 2027.11), titles and annotations (#68)."""
    from homeassistant.core import Context
    from homeassistant.helpers import llm

    from custom_components.homeslice.llm import HomesliceAPI

    def context(user) -> llm.LLMContext:
        return llm.LLMContext(platform="test", context=Context(user_id=user.id), language="en", assistant="conversation", device_id=None)

    api = await HomesliceAPI(hass=hass, id="homeslice", name="Homeslice").async_get_api_instance(context(hass_admin_user))
    tools = {t.name: t for t in api.tools}
    for name in ("homeslice__get_guide", "homeslice__get_house", "homeslice__validate_house"):
        annotations = tools[name].annotations
        assert tools[name].title and annotations.read_only and not annotations.destructive and not annotations.open_world
    save = tools["homeslice__save_house"]
    assert save.title and not save.annotations.read_only and save.annotations.destructive and save.annotations.idempotent

    result = await tools["homeslice__get_guide"].async_call(hass, llm.ToolInput("homeslice__get_guide", {}), context(hass_admin_user))
    assert isinstance(result, llm.ToolResult) and not result.error
    # an invalid house is a successful check, but a refused save is an error
    checked = await tools["homeslice__validate_house"].async_call(hass, llm.ToolInput("homeslice__validate_house", {"yaml": "schema: 2\nlevels: []"}), context(hass_admin_user))
    assert not checked.error and checked.data["valid"] is False
    bad = await save.async_call(hass, llm.ToolInput("homeslice__save_house", {"yaml": "schema: 2\nlevels: []"}), context(hass_admin_user))
    assert bad.error and bad.data["saved"] is False
    refused = await save.async_call(hass, llm.ToolInput("homeslice__save_house", {"yaml": VALID_YAML}), context(hass_read_only_user))
    assert refused.error and "administrator" in refused.data["errors"]
    good = await save.async_call(hass, llm.ToolInput("homeslice__save_house", {"yaml": VALID_YAML}), context(hass_admin_user))
    assert not good.error and good.data["saved"] is True


def test_private_house_book_entries_are_taken_out_everywhere() -> None:
    """A private `info` goes wherever it is; the rest of the house and public info stay."""
    from custom_components.homeslice.store import for_user, without_private

    house = {
        "levels": [
            {
                "rooms": [
                    {"id": "hall", "info": {"note": "Paint: white"}, "furniture": [{"type": "item", "info": {"name": "Alarm panel", "note": "Code 1234", "private": True}}]},
                ],
                "openings": [{"room": "hall", "info": {"name": "Front door", "private": False, "notes": [{"text": "Spare key: with the neighbours"}, {"text": "Door code 4711", "private": True}]}}],
            }
        ],
        "facade_openings": [{"id": "w", "info": {"note": "Spare key under the pot", "private": True}}],
    }
    public = without_private(house)
    assert "info" not in public["levels"][0]["rooms"][0]["furniture"][0]
    assert "info" not in public["facade_openings"][0]
    assert public["levels"][0]["rooms"][0]["info"] == {"note": "Paint: white"}
    assert public["levels"][0]["openings"][0]["info"]["name"] == "Front door"
    # a private note in a public entry goes, the others stay
    assert public["levels"][0]["openings"][0]["info"]["notes"] == [{"text": "Spare key: with the neighbours"}]
    # the stored house is left as it is
    assert house["levels"][0]["rooms"][0]["furniture"][0]["info"]["private"] is True

    class Someone:
        is_admin = False

    class Admin:
        is_admin = True

    assert for_user(house, Admin()) is house
    assert for_user(house, Someone()) == public
    # no one known: like someone who isn't an admin
    assert for_user(house, None) == public


async def test_private_house_book_entries_only_reach_admins(hass: HomeAssistant, setup, hass_ws_client, hass_client, hass_read_only_access_token, hass_admin_user, hass_read_only_user) -> None:
    """The websocket API, the HTTP API, the guide and the assistants' tools leave private entries out for non-admins."""
    from homeassistant.core import Context
    from homeassistant.helpers import llm

    from custom_components.homeslice.llm import TOOLS

    store = hass.data[DOMAIN]["store"]
    model = store.get("home")
    room = model["levels"][0]["rooms"][0]
    room["info"] = {"note": "Paint: white"}
    room.setdefault("furniture", []).append({"type": "shelf", "at": [1, 1], "info": {"name": "Alarm panel", "note": "Code 1234", "private": True}})
    await store.async_save("home", model, "test")

    admin = await hass_ws_client(hass)
    someone = await hass_ws_client(hass, hass_read_only_access_token)

    async def ws(client, msg):
        await client.send_json_auto_id(msg)
        return (await client.receive_json())["result"]

    def pieces(m):
        return m["levels"][0]["rooms"][0]["furniture"]

    assert any(f.get("info", {}).get("note") == "Code 1234" for f in pieces(await ws(admin, {"type": "homeslice/model"})))
    theirs = await ws(someone, {"type": "homeslice/model"})
    assert not any("Code 1234" in str(f) for f in pieces(theirs))
    assert theirs["levels"][0]["rooms"][0]["info"] == {"note": "Paint: white"}

    # a subscription: the first model and every change
    await someone.send_json_auto_id({"type": "homeslice/subscribe"})
    assert (await someone.receive_json())["success"]
    assert "Code 1234" not in str((await someone.receive_json())["event"]["model"])
    await store.async_save("home", model, "test")
    assert "Code 1234" not in str((await someone.receive_json())["event"]["model"])

    assert "Code 1234" not in (await ws(someone, {"type": "homeslice/guide", "house": "home"}))["guide"]
    assert "Code 1234" in (await ws(admin, {"type": "homeslice/guide", "house": "home"}))["guide"]

    # the HTTP API
    resp = await (await hass_client(hass_read_only_access_token)).get("/api/homeslice/houses/home")
    text = await resp.text()
    assert resp.status == 200 and "Code 1234" not in text and "Paint: white" in text
    assert "Code 1234" in await (await (await hass_client()).get("/api/homeslice/houses/home")).text()

    # the assistants' tools, as the user they work for
    tools = {t.name: t for t in TOOLS}

    def context(user):
        return llm.LLMContext(platform="test", context=Context(user_id=user.id), language="en", assistant="conversation", device_id=None)

    async def get_house(user):
        result = await tools["homeslice__get_house"].async_call(hass, llm.ToolInput("homeslice__get_house", {}), context(user))
        return (result.data if isinstance(result, llm.ToolResult) else result)["yaml"]

    assert "Code 1234" not in await get_house(hass_read_only_user)
    assert "Code 1234" in await get_house(hass_admin_user)
    guide = await tools["homeslice__get_guide"].async_call(hass, llm.ToolInput("homeslice__get_guide", {"house": "home"}), context(hass_read_only_user))
    assert "Code 1234" not in (guide.data if isinstance(guide, llm.ToolResult) else guide)["guide"]


async def test_photo_upload_is_shrunk_turned_upright_and_without_metadata(hass: HomeAssistant, setup, hass_ws_client, hass_client, hass_read_only_access_token, tmp_path: Path) -> None:
    """A phone's photo: kept small, as the camera was held, and without its GPS position."""
    import io

    from PIL import Image

    def data_url(img: Image.Image, fmt: str, **save) -> str:
        out = io.BytesIO()
        img.save(out, fmt, **save)
        return f"data:image/{fmt.lower()};base64," + base64.b64encode(out.getvalue()).decode()

    exif = Image.Exif()
    exif[0x0112] = 6  # orientation: the camera held turned
    exif[0x8825] = {1: "N", 2: (48.0, 22.0, 0.0)}  # a GPS position
    photo = data_url(Image.new("RGB", (4000, 3000), (200, 180, 40)), "JPEG", exif=exif)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "homeslice/assets/photo/upload", "name": "Main water shutoff.JPG", "data": photo})
    result = (await client.receive_json())["result"]
    assert result["file"].startswith("main-water-shutoff-") and result["file"].endswith(".jpg")
    kept = tmp_path / "homeslice" / "assets" / "photos" / result["file"]
    with Image.open(kept) as img:
        assert img.size == (1200, 1600)  # upright, at most 1600 px
        assert not img.getexif()  # no metadata at all: no position, no camera
    resp = await (await hass_client()).get(f"/api/homeslice/photos/{result['file']}")
    assert resp.status == 200 and resp.content_type == "image/jpeg" and await resp.read() == kept.read_bytes()
    # a picture frame's picture: at most 1024 px
    await client.send_json_auto_id({"type": "homeslice/assets/photo/upload", "name": "Holiday.jpg", "data": photo, "px": 1024})
    framed = (await client.receive_json())["result"]
    with Image.open(tmp_path / "homeslice" / "assets" / "photos" / framed["file"]) as img:
        assert img.size == (768, 1024)

    async def refused(data: str, token: str | None = None) -> dict:
        c = await hass_ws_client(hass, token) if token else client
        await c.send_json_auto_id({"type": "homeslice/assets/photo/upload", "name": "x", "data": data})
        reply = await c.receive_json()
        assert not reply["success"]
        return reply["error"]

    assert (await refused("data:image/png;base64," + base64.b64encode(b"not a picture").decode()))["code"] == "invalid_photo"
    assert "JPEG, PNG or WebP" in (await refused(data_url(Image.new("RGB", (10, 10)), "GIF")))["message"]
    assert (await refused("data:text/plain;base64,aGk="))["code"] == "invalid_photo"
    assert (await refused(photo, hass_read_only_access_token))["code"] == "unauthorized"



async def test_photos_need_a_login_and_private_ones_an_admin(hass: HomeAssistant, setup, hass_ws_client, hass_client, hass_client_no_auth, hass_read_only_access_token) -> None:
    """No photo without a login, also by its full address; a private entry's only for admins, whoever signs the address."""
    client = await hass_ws_client(hass)

    async def upload(name: str) -> str:
        await client.send_json_auto_id({"type": "homeslice/assets/photo/upload", "name": name, "data": PNG})
        return (await client.receive_json())["result"]["file"]

    shown, framed, noted, covering, private, private_note, unused = [await upload(n) for n in ("shown", "framed", "noted", "covering", "private", "private-note", "unused")]
    house = model()
    room = house["levels"][0]["rooms"][0]
    room["info"] = {"note": f"The valve:\n\n![closed]({noted})", "photos": [shown], "notes": [{"text": f"![]({private_note})", "private": True}]}
    room["furniture"] = [
        {"type": "item", "at": [1, 1], "model": "modern:picture_frame", "picture": framed},
        {"type": "sofa", "at": [2, 3], "finish": f"photo:{covering}@0.6"},
        {"type": "shelf", "at": [2, 1], "info": {"photos": [private], "private": True}},
    ]
    await hass.data[DOMAIN]["store"].async_save("home", house, "test")

    everyone, admins = [shown, framed, noted, covering], [private, private_note, unused]
    nobody, admin, someone = await hass_client_no_auth(), await hass_client(), await hass_client(hass_read_only_access_token)

    async def status(who, file: str) -> int:
        return (await who.get(f"/api/homeslice/photos/{file}")).status

    for file in everyone + admins:
        assert await status(nobody, file) == 401
        assert (await nobody.get(f"/homeslice_assets/photos/{file}")).status == 404
        assert await status(admin, file) == 200
    assert [await status(someone, f) for f in everyone] == [200] * 4
    assert [await status(someone, f) for f in admins] == [404] * 3
    assert await status(admin, "gone-0000000000000000.jpg") == 404
    for odd in ("..%2F..%2Fcustom_models.json", "custom_models.json", ".jpg"):
        assert await status(admin, odd) in (400, 404)

    # as the card shows them: an address signed for the user, without another login
    async def signed(token: str | None, file: str) -> int:
        ws = await hass_ws_client(hass, token) if token else client
        await ws.send_json_auto_id({"type": "auth/sign_path", "path": f"/api/homeslice/photos/{file}", "expires": 60})
        return (await nobody.get((await ws.receive_json())["result"]["path"])).status

    assert await signed(None, private) == 200
    assert await signed(hass_read_only_access_token, shown) == 200
    assert await signed(hass_read_only_access_token, private) == 404


async def test_backup_over_http_for_scripts(hass: HomeAssistant, setup, hass_client, hass_read_only_access_token) -> None:
    """GET /api/homeslice/backup gives the zip, POST restores one; admins only."""
    import io
    import zipfile

    admin = await hass_client()
    resp = await admin.get("/api/homeslice/backup")
    assert resp.status == 200 and resp.content_type == "application/zip"
    assert resp.headers["Content-Disposition"].startswith('attachment; filename="homeslice-backup-')
    blob = await resp.read()
    assert "houses/home.json" in zipfile.ZipFile(io.BytesIO(blob)).namelist()
    resp = await admin.post("/api/homeslice/backup", data=blob)
    assert resp.status == 200 and (await resp.json())["houses"] == ["home"]
    resp = await admin.post("/api/homeslice/backup", data=b"not a zip")
    assert resp.status == 400 and "zip" in (await resp.json())["message"]
    someone = await hass_client(hass_read_only_access_token)
    assert (await someone.get("/api/homeslice/backup")).status == 403
    assert (await someone.post("/api/homeslice/backup", data=blob)).status == 403
