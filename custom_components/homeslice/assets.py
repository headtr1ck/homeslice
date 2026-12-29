"""Furniture models from outside the bundle: Poly Haven's and the user's own; and the
house book's photos.

Uploads live in <config>/homeslice/assets (so they are part of backups); what Poly Haven
gives again any time lives in <config>/.cache/homeslice, which Home Assistant's backups leave
out. Models are served at ASSETS_URL to every device, photos only with a login (rest_api.py). Poly Haven models are downloaded once, the first time a house
uses one (https://polyhaven.com, CC0); custom ones are uploaded in the editor as .glb.
"""

from __future__ import annotations

import asyncio
import base64
import io
import json
import logging
import re
import secrets
import shutil
import struct
import time
from pathlib import Path, PurePosixPath
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store

from .const import MODEL_DIR
from .glbshrink import MAX_PX, shrink_glb
from .glbsimplify import MAX_TRIANGLES, simplify_glb, triangle_count

# what a stored model was made light for: pictures at most MAX_PX, meshes at most MAX_TRIANGLES
# (models kept before choosing was possible; they keep the detail they have)
LIGHT = f"{MAX_PX}px/{MAX_TRIANGLES}tri"
# how many triangles a new model keeps unless another detail is chosen: a piece is drawn a few
# dozen pixels wide, where 10,000 look like the original, and a house has dozens of them
DEFAULT_DETAIL = 10_000

_LOGGER = logging.getLogger(__name__)

ASSETS_URL = "/homeslice_assets"
ASSETS_DIR = "assets"
# what Poly Haven gives again any time, kept in CACHE_DIR
CACHE_DIR = ".cache"
DOWNLOADED = ("polyhaven", "textures")
# models on their way in (uploaded or downloaded, not kept yet), compared at several levels of
# detail before one is chosen: in the cache, gone after an hour or a restart
DRAFTS = "drafts"
DRAFT_KEEP = 3600
# the most triangles a model may be asked to keep (0: all of them)
MAX_DETAIL = 1_000_000

POLYHAVEN_API = "https://api.polyhaven.com"
POLYHAVEN_FILES = "https://dl.polyhaven.org/"
# Poly Haven asks every API client for its own User-Agent
USER_AGENT = "Homeslice (Home Assistant integration; https://github.com/headtr1ck/homeslice)"
# the categories a home and its garden have: furniture, lamps, plants, decoration, things on
# shelves and in the kitchen, garden stones (not buildings, ships or industrial plant)
POLYHAVEN_CATEGORIES = {
    "furniture", "seating", "table", "lighting", "shelves", "bed", "potted plants", "plants", "trees",
    "flowers", "appliances", "decorative", "vases", "wall decoration", "electronics", "office", "books",
    "props", "containers", "dishes", "food", "tools", "instrument", "rocks", "ground cover", "grass",
}
# textures for floors, walls, facades and furniture (not roads, terrain or aerial scans)
TEXTURE_CATEGORIES = {
    "floor", "wall", "wood", "brick", "plaster-concrete", "concrete", "tiles", "fabric", "cobblestone",
    "gravel", "plaster", "raw wood", "roofing", "sandstone", "leather",
}
TEXTURE_EXCLUDE = {"aerial", "road", "asphalt", "terrain", "snow"}
MAX_TEXTURE_BYTES = 5_000_000
CATALOG_TTL = 24 * 3600
MAX_POLYHAVEN_BYTES = 40_000_000
RESOLUTION = "1k"

# a data: URL of a .glb (the editor reads the file); 12 MB of model at most
MAX_UPLOAD_CHARS = 16_000_000
GLB_PREFIXES = ("data:model/gltf-binary;base64,", "data:application/octet-stream;base64,", "data:;base64,")
ID = re.compile(r"^[A-Za-z0-9_-]{1,80}$")


# the house book's photos: shown in a panel, so 1600 px is plenty; pictures from phones are
# large, so the upload may be too (as a data URL)
PHOTO_PX = 1600
# a picture frame's picture: plenty for a frame on a wall, light to load in the card
PICTURE_PX = 1024
MAX_PHOTO_CHARS = 20_000_000
# a picture claiming more pixels than this is refused before it is decoded
MAX_PHOTO_PIXELS = 60_000_000
PHOTO_NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,48}-[0-9a-f]{16}\.(jpg|png)$")


class AssetError(ValueError):
    """A model that can't be fetched or stored."""


# the only files a Poly Haven model may bring: they are served from Home Assistant's own
# address, so nothing a browser would run (HTML, SVG, scripts)
POLYHAVEN_SUFFIXES = {".gltf", ".bin", ".jpg", ".jpeg", ".png", ".webp"}
# where the names of uploaded models are kept: outside the served folder
CUSTOM_INDEX = "custom_models.json"
# downloads no house uses are removed after a week; what was fetched within the hour is left alone
UNUSED_GRACE = 3600
UNUSED_KEEP = 7 * 24 * 3600


def glb_json(blob: bytes) -> Any:
    """The JSON part of a .glb; AssetError if it isn't one."""
    if len(blob) < 20 or blob[:4] != b"glTF":
        raise AssetError("This is not a .glb file")
    length, kind = struct.unpack_from("<I4s", blob, 12)
    if kind != b"JSON" or 20 + length > len(blob):
        raise AssetError("This is not a .glb file")
    # its header says how long it is: shorter is a download cut off
    if struct.unpack_from("<I", blob, 8)[0] != len(blob):
        raise AssetError("The .glb file is incomplete")
    try:
        return json.loads(blob[20 : 20 + length])
    except ValueError as err:
        raise AssetError("This is not a .glb file") from err


def check_links(gltf: Any, files: bool = False) -> None:
    """Refuse models that load files from elsewhere.

    A glTF's buffers and images may name any URL; the browser of every screen showing the
    house would fetch it (telling a stranger's server when and where the house is shown).
    Only embedded data is allowed, and with `files` files next to the model.
    """
    if not isinstance(gltf, dict):
        raise AssetError("This is not a glTF model")
    for key in ("buffers", "images"):
        for item in gltf.get(key) or []:
            uri = item.get("uri") if isinstance(item, dict) else None
            if uri is None or (isinstance(uri, str) and uri.startswith("data:")):
                continue
            path = PurePosixPath(uri) if isinstance(uri, str) else None
            if not files or path is None or ":" in uri or uri.startswith(("/", "\\")) or "\\" in uri or ".." in path.parts:
                raise AssetError("The model loads files from elsewhere; only self-contained models are allowed")


def check_glb(blob: bytes) -> None:
    """Refuse a .glb that isn't one or loads files from elsewhere (blocking: a large one takes a while to read)."""
    check_links(glb_json(blob))


def clean_photo(blob: bytes, px: int = PHOTO_PX) -> tuple[bytes, str]:
    """A picture made fit to keep and show (blocking): a JPEG, PNG or WebP only; upright as
    the camera was held; at most `px` (PHOTO_PX for the house book); and saved again without its metadata, so a phone's
    GPS position of the house is never kept. Returns the bytes and their type (jpg or png)."""
    from PIL import Image, ImageOps  # part of Home Assistant

    try:
        with Image.open(io.BytesIO(blob)) as opened:
            if opened.format not in ("JPEG", "PNG", "WEBP"):
                raise AssetError("Upload a JPEG, PNG or WebP picture")
            width, height = opened.size
            if width * height > MAX_PHOTO_PIXELS:
                raise AssetError("The picture has too many pixels")
            img = ImageOps.exif_transpose(opened)
            img.thumbnail((px, px))
            see_through = img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info)
            out = io.BytesIO()
            if see_through:
                img.convert("RGBA").save(out, "PNG", optimize=True)
                return out.getvalue(), "png"
            img.convert("RGB").save(out, "JPEG", quality=85, optimize=True)
            return out.getvalue(), "jpg"
    except AssetError:
        raise
    except Exception as err:  # noqa: BLE001 (whatever Pillow raises on a broken file)
        raise AssetError("This file isn't a picture Homeslice can read") from err


def check_photo(blob: bytes) -> None:
    """A kept photo as it should be (blocking): a JPEG or PNG, not too large (a backup's, before it is restored)."""
    from PIL import Image  # part of Home Assistant

    try:
        with Image.open(io.BytesIO(blob)) as img:
            ok = img.format in ("JPEG", "PNG") and img.size[0] * img.size[1] <= MAX_PHOTO_PIXELS
            img.verify()
    except Exception as err:  # noqa: BLE001 (whatever Pillow raises on a broken file)
        raise AssetError("This file isn't a picture Homeslice can read") from err
    if not ok:
        raise AssetError("Only JPEG and PNG photos are kept")


def photo_file_name(name: str, ext: str) -> str:
    """A photo's file name: readable from its name, with a part of its own (two photos of one name)."""
    stem = re.sub(r"\.[A-Za-z0-9]{1,5}$", "", name or "")
    readable = re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")[:48].strip("-") or "photo"
    return f"{readable}-{secrets.token_hex(8)}.{ext}"


class Assets:
    """Downloaded and uploaded models, and the house book's photos."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.root = Path(hass.config.path(MODEL_DIR, ASSETS_DIR))
        # downloads that come back by themselves: out of backups
        self.cache = Path(hass.config.path(CACHE_DIR, "homeslice"))
        self._catalog: tuple[float, list[dict[str, Any]]] | None = None
        self._textures: tuple[float, list[dict[str, Any]]] | None = None
        self._fetching: dict[str, asyncio.Task[None]] = {}
        # drafts: their name, where they came from, the id they replace, when they came
        self._drafts: dict[str, dict[str, Any]] = {}
        self._unused_store: Store[dict[str, float]] = Store(hass, 1, "homeslice.unused_assets")

    def ensure_dirs(self) -> None:
        """Create the folders (blocking)."""
        for kind in DOWNLOADED:
            # they used to be next to the uploads, in backups
            old, new = self.root / kind, self.folder(kind)
            new.mkdir(parents=True, exist_ok=True)
            if old.is_dir():
                for item in old.iterdir():
                    if not (new / item.name).exists():
                        shutil.move(item, new / item.name)
                shutil.rmtree(old, ignore_errors=True)
        (self.root / "custom").mkdir(parents=True, exist_ok=True)
        (self.root / "photos").mkdir(parents=True, exist_ok=True)
        # drafts don't outlive a restart (their names were only in memory)
        shutil.rmtree(self.folder(DRAFTS), ignore_errors=True)
        self.folder(DRAFTS).mkdir(parents=True, exist_ok=True)
        # the index used to live in the served folder, where anyone could read it
        old = self.root / "custom" / "index.json"
        if old.exists() and not self._index_path.exists():
            old.replace(self._index_path)
        old.unlink(missing_ok=True)

    def folder(self, kind: str) -> Path:
        """Where a kind of asset is kept: "polyhaven", "textures", "custom", "photos" or "drafts"."""
        return (self.cache if kind in (*DOWNLOADED, DRAFTS) else self.root) / kind

    @property
    def _index_path(self) -> Path:
        return self.root.parent / CUSTOM_INDEX

    # ----- Poly Haven -----

    async def _get_json(self, url: str) -> Any:
        session = async_get_clientsession(self.hass)
        async with session.get(url, headers={"User-Agent": USER_AGENT}, timeout=30) as resp:
            if resp.status != 200:
                raise AssetError(f"Poly Haven answered {resp.status}")
            return await resp.json(content_type=None)

    async def async_catalog(self) -> list[dict[str, Any]]:
        """Poly Haven's models for homes (cached for a day)."""
        if self._catalog and time.monotonic() - self._catalog[0] < CATALOG_TTL:
            return self._catalog[1]
        data = await self._get_json(f"{POLYHAVEN_API}/assets?t=models")
        items = []
        for asset_id, a in data.items():
            categories = [c for c in a.get("categories", []) if not c.startswith("collection:")]
            if not ID.match(asset_id) or not POLYHAVEN_CATEGORIES.intersection(categories):
                continue
            dims = a.get("dimensions") or []
            items.append(
                {
                    "id": asset_id,
                    "name": a.get("name", asset_id),
                    "categories": categories,
                    "tags": a.get("tags", []),
                    # millimetres: width, depth, height
                    "dimensions": [round(float(v) / 1000, 3) for v in dims[:3]] if len(dims) >= 3 else None,
                    "thumbnail": a.get("thumbnail_url"),
                    "downloads": a.get("download_count", 0),
                }
            )
        items.sort(key=lambda i: -i["downloads"])
        self._catalog = (time.monotonic(), items)
        return items

    def polyhaven_url(self, asset_id: str) -> str:
        return f"{ASSETS_URL}/polyhaven/{asset_id}/{asset_id}_{RESOLUTION}.gltf"

    def _polyhaven_ready(self, asset_id: str) -> bool:
        return (self.folder("polyhaven") / asset_id / f"{asset_id}_{RESOLUTION}.gltf").exists()

    async def async_polyhaven(self, asset_id: str) -> str:
        """Downloads a model (once) and returns where it is served."""
        if not ID.match(asset_id):
            raise AssetError("Not a Poly Haven model id")
        if await self.hass.async_add_executor_job(self._polyhaven_ready, asset_id):
            return self.polyhaven_url(asset_id)
        # one download per model, however many ask at once
        task = self._fetching.get(asset_id)
        if task is None:
            task = self.hass.async_create_task(self._download(asset_id), f"homeslice download {asset_id}")
            self._fetching[asset_id] = task
            task.add_done_callback(lambda _: self._fetching.pop(asset_id, None))
        try:
            await asyncio.shield(task)
        except AssetError:
            raise
        except Exception as err:  # noqa: BLE001 - network errors and the like
            raise AssetError(f"Download failed: {err}") from err
        return self.polyhaven_url(asset_id)

    async def _download(self, asset_id: str) -> None:
        files = await self._get_json(f"{POLYHAVEN_API}/files/{asset_id}")
        entry = (files.get("gltf") or {}).get(RESOLUTION, {}).get("gltf")
        if not entry:
            raise AssetError("Poly Haven has no glTF of this model")
        wanted = {f"{asset_id}_{RESOLUTION}.gltf": entry["url"]}
        for rel, inc in (entry.get("include") or {}).items():
            wanted[rel] = inc["url"]
        total = entry.get("size", 0) + sum(i.get("size", 0) for i in (entry.get("include") or {}).values())
        if total > MAX_POLYHAVEN_BYTES:
            raise AssetError("This model is too large")
        target = self.folder("polyhaven") / asset_id
        session = async_get_clientsession(self.hass)
        blobs: dict[Path, bytes] = {}
        for rel, url in wanted.items():
            path = PurePosixPath(rel)
            if path.is_absolute() or ".." in path.parts or path.suffix.lower() not in POLYHAVEN_SUFFIXES or not url.startswith(POLYHAVEN_FILES):
                raise AssetError("Unexpected file in the model")
            async with session.get(url, headers={"User-Agent": USER_AGENT}, timeout=120) as resp:
                if resp.status != 200:
                    raise AssetError(f"Poly Haven answered {resp.status}")
                blobs[target / path] = await resp.read()
        gltf = blobs[target / f"{asset_id}_{RESOLUTION}.gltf"]
        try:
            await self.hass.async_add_executor_job(lambda: check_links(json.loads(gltf), files=True))
        except ValueError as err:
            raise AssetError(f"Unusable model: {err}") from err

        def write() -> None:
            # the .gltf last: it marks the model as complete
            for path, blob in sorted(blobs.items(), key=lambda kv: kv[0].suffix == ".gltf"):
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(blob)

        await self.hass.async_add_executor_job(write)
        _LOGGER.info("Downloaded Poly Haven model %s", asset_id)

    async def async_ensure_models(self, model: dict[str, Any]) -> None:
        """Downloads the Poly Haven models and textures a house uses (e.g. one imported from a file)."""
        for asset_id in sorted(polyhaven_refs(model)):
            try:
                await self.async_polyhaven(asset_id)
            except AssetError as err:
                _LOGGER.warning("Could not fetch Poly Haven model %s: %s", asset_id, err)
        for asset_id in sorted(texture_refs(model)):
            try:
                await self.async_texture(asset_id)
            except AssetError as err:
                _LOGGER.warning("Could not fetch Poly Haven texture %s: %s", asset_id, err)

    # ----- Poly Haven textures -----

    async def async_texture_catalog(self) -> list[dict[str, Any]]:
        """Poly Haven's textures for floors, walls and facades (cached for a day)."""
        if self._textures and time.monotonic() - self._textures[0] < CATALOG_TTL:
            return self._textures[1]
        data = await self._get_json(f"{POLYHAVEN_API}/assets?t=textures")
        items = []
        for asset_id, a in data.items():
            categories = [c for c in a.get("categories", []) if not c.startswith("collection:")]
            if not ID.match(asset_id) or not TEXTURE_CATEGORIES.intersection(categories) or TEXTURE_EXCLUDE.intersection(categories):
                continue
            dims = a.get("dimensions") or []
            floor = "floor" in categories or "cobblestone" in categories or "gravel" in categories
            wall = bool({"wall", "brick", "plaster"}.intersection(categories)) or "roofing" in categories
            items.append(
                {
                    "id": asset_id,
                    "name": a.get("name", asset_id),
                    "categories": categories,
                    "tags": a.get("tags", []),
                    # millimetres: what one copy of the texture covers
                    "size": [round(float(v) / 1000, 3) for v in dims[:2]] if len(dims) >= 2 else [2.0, 2.0],
                    "on": [] if "leather" in categories else ["floor", "wall"] if floor == wall else ["floor"] if floor else ["wall"],
                    "thumbnail": a.get("thumbnail_url"),
                    "downloads": a.get("download_count", 0),
                }
            )
        items.sort(key=lambda i: -i["downloads"])
        self._textures = (time.monotonic(), items)
        return items

    def texture_url(self, asset_id: str) -> str:
        return f"{ASSETS_URL}/textures/{asset_id}/{asset_id}_diff_{RESOLUTION}.jpg"

    async def async_texture(self, asset_id: str) -> dict[str, Any]:
        """Downloads a texture's colour map (once); where it is served and the metres it covers."""
        if not ID.match(asset_id):
            raise AssetError("Not a Poly Haven texture id")
        folder = self.folder("textures") / asset_id
        info = folder / "info.json"

        def read() -> Any:
            return json.loads(info.read_text()) if info.exists() else None

        known = await self.hass.async_add_executor_job(read)
        if known:
            return {"url": self.texture_url(asset_id), "size": known["size"]}
        catalog = {t["id"]: t for t in await self.async_texture_catalog()}
        if asset_id not in catalog:
            raise AssetError("Poly Haven has no such texture")
        files = await self._get_json(f"{POLYHAVEN_API}/files/{asset_id}")
        entry = (files.get("Diffuse") or {}).get(RESOLUTION, {}).get("jpg")
        if not entry or not str(entry.get("url", "")).startswith(POLYHAVEN_FILES):
            raise AssetError("Poly Haven has no colour map of this texture")
        if entry.get("size", 0) > MAX_TEXTURE_BYTES:
            raise AssetError("This texture is too large")
        session = async_get_clientsession(self.hass)
        async with session.get(entry["url"], headers={"User-Agent": USER_AGENT}, timeout=120) as resp:
            if resp.status != 200:
                raise AssetError(f"Poly Haven answered {resp.status}")
            blob = await resp.read()
        if blob[:3] != b"\xff\xd8\xff":
            raise AssetError("This is not a JPEG image")
        size = catalog[asset_id]["size"]

        def write() -> None:
            folder.mkdir(parents=True, exist_ok=True)
            (folder / f"{asset_id}_diff_{RESOLUTION}.jpg").write_bytes(blob)
            # last: it marks the texture as complete
            info.write_text(json.dumps({"size": size, "name": catalog[asset_id]["name"]}))

        await self.hass.async_add_executor_job(write)
        _LOGGER.info("Downloaded Poly Haven texture %s", asset_id)
        return {"url": self.texture_url(asset_id), "size": size}

    # ----- custom models -----

    def _custom_index(self) -> dict[str, Any]:
        index = self._index_path
        return json.loads(index.read_text()) if index.exists() else {}

    def custom_meta(self, asset_id: str) -> dict[str, Any]:
        """What is known of a stored model; empty if none (blocking)."""
        return self._custom_index().get(asset_id) or {}

    async def async_custom_list(self) -> list[dict[str, Any]]:
        """The uploaded models: id, name, url, size."""
        index = await self.hass.async_add_executor_job(self._custom_index)
        return [{"id": i, "url": f"{ASSETS_URL}/custom/{i}.glb", **meta} for i, meta in sorted(index.items(), key=lambda kv: kv[1]["name"].lower())]

    async def async_custom_upload(self, name: str, data: str, draft: bool = False) -> dict[str, Any]:
        """Stores an uploaded .glb under a new, unguessable id (or keeps it as a draft first)."""
        if not isinstance(data, str) or not data.startswith(GLB_PREFIXES):
            raise AssetError("Upload a .glb file (binary glTF)")
        if len(data) > MAX_UPLOAD_CHARS:
            raise AssetError("The model is too large (12 MB at most)")

        def read() -> bytes:
            blob = base64.b64decode(data.split(",", 1)[1])
            check_glb(blob)
            return blob

        blob = await self.hass.async_add_executor_job(read)
        if draft:
            return await self.async_draft(name, blob)
        return await self.async_custom_store(name, blob)

    async def async_custom_store(
        self, name: str, blob: bytes, meta: dict[str, Any] | None = None, asset_id: str | None = None, detail: int | None = None, small: bytes | None = None
    ) -> dict[str, Any]:
        """Keeps a checked .glb under a new, unguessable id (with where it came from, if anywhere);
        or again under its own id (a model downloaded again). `detail`: the most triangles it
        keeps (0: all), DEFAULT_DETAIL unless chosen; `small`: the model made light already."""
        asset_id = asset_id or secrets.token_hex(12)
        name = (name or "Model").strip()[:80] or "Model"
        detail = DEFAULT_DETAIL if detail is None else detail

        def write() -> dict[str, Any]:
            # fewer triangles and its pictures scaled down (a 4K texture on a chair is never seen)
            light = small if small is not None else _shrunk(blob, detail)
            (self.root / "custom" / f"{asset_id}.glb").write_bytes(light)
            index = self._custom_index()
            index[asset_id] = {
                "name": name,
                "bytes": len(light),
                **(meta or {}),
                "shrunk": LIGHT,
                "detail": detail,
                "triangles": triangle_count(light),
                "original_triangles": triangle_count(blob),
            }
            index[asset_id].pop("original_bytes", None)
            if len(light) < len(blob):
                index[asset_id]["original_bytes"] = len(blob)
            self._index_path.write_text(json.dumps(index, indent=1))
            return index[asset_id]

        stored = await self.hass.async_add_executor_job(write)
        return {"id": asset_id, "url": f"{ASSETS_URL}/custom/{asset_id}.glb", **stored}

    # ----- drafts: a model compared at several levels of detail before it is kept -----

    async def async_draft(self, name: str, blob: bytes, meta: dict[str, Any] | None = None, asset_id: str | None = None) -> dict[str, Any]:
        """Holds a checked .glb as a draft: its id, name, address, size and triangles, and the
        detail suggested for it (DEFAULT_DETAIL, or 0 when it has fewer)."""
        draft = secrets.token_hex(12)
        folder = self.folder(DRAFTS)
        now = time.time()
        for old in [d for d, v in self._drafts.items() if now - v["at"] > DRAFT_KEEP]:
            await self.async_draft_discard(old)

        def write() -> int:
            folder.mkdir(parents=True, exist_ok=True)
            (folder / f"{draft}.glb").write_bytes(blob)
            return triangle_count(blob)

        triangles = await self.hass.async_add_executor_job(write)
        name = (name or "Model").strip()[:80] or "Model"
        self._drafts[draft] = {"name": name, "meta": meta or {}, "asset_id": asset_id, "at": now}
        return {
            "draft": draft,
            "name": name,
            "url": f"{ASSETS_URL}/{DRAFTS}/{draft}.glb",
            "bytes": len(blob),
            "triangles": triangles,
            "suggested": DEFAULT_DETAIL if triangles > DEFAULT_DETAIL else 0,
            **({"thumbnail": meta["thumbnail"]} if meta and meta.get("thumbnail") else {}),
        }

    def _draft_path(self, draft: str, detail: int | None = None) -> Path:
        if draft not in self._drafts:
            raise AssetError("This model is no longer waiting: add it again")
        if detail is not None and not 0 <= detail <= MAX_DETAIL:
            raise AssetError(f"Detail is a number of triangles, at most {MAX_DETAIL}")
        return self.folder(DRAFTS) / (f"{draft}.glb" if detail is None else f"{draft}-{detail}.glb")

    async def async_draft_preview(self, draft: str, detail: int) -> dict[str, Any]:
        """The draft as it would be kept with at most `detail` triangles (0: all): its address,
        size and triangles. Made once per detail."""
        original, path = self._draft_path(draft), self._draft_path(draft, detail)

        def make() -> dict[str, int]:
            if not path.exists():
                path.write_bytes(_shrunk(original.read_bytes(), detail))
            light = path.read_bytes()
            return {"bytes": len(light), "triangles": triangle_count(light)}

        return {"url": f"{ASSETS_URL}/{DRAFTS}/{path.name}", **await self.hass.async_add_executor_job(make), "detail": detail}

    async def async_draft_keep(self, draft: str, detail: int) -> dict[str, Any]:
        """Keeps the draft with at most `detail` triangles (0: all), as a model of the house."""
        original, path = self._draft_path(draft), self._draft_path(draft, detail)
        info = self._drafts[draft]

        def read() -> tuple[bytes, bytes | None]:
            return original.read_bytes(), path.read_bytes() if path.exists() else None

        blob, small = await self.hass.async_add_executor_job(read)
        stored = await self.async_custom_store(info["name"], blob, info["meta"], info["asset_id"], detail, small)
        await self.async_draft_discard(draft)
        return stored

    async def async_draft_discard(self, draft: str) -> None:
        """Forgets a draft and its previews."""
        if self._drafts.pop(draft, None) is None:
            return

        def remove() -> None:
            for f in self.folder(DRAFTS).glob(f"{draft}*.glb"):
                f.unlink(missing_ok=True)

        await self.hass.async_add_executor_job(remove)

    # ----- the house book's photos -----

    async def async_photo_upload(self, name: str, data: str, px: int = PHOTO_PX) -> dict[str, Any]:
        """Keeps an uploaded picture, cleaned (see clean_photo) and at most px, under a new file name."""
        if not isinstance(data, str) or not data.startswith("data:image/") or "," not in data:
            raise AssetError("Upload a JPEG, PNG or WebP picture")
        if len(data) > MAX_PHOTO_CHARS:
            raise AssetError("The picture is too large (15 MB at most)")

        def keep() -> dict[str, Any]:
            try:
                blob = base64.b64decode(data.split(",", 1)[1], validate=True)
            except ValueError as err:
                raise AssetError("The upload is broken") from err
            small, ext = clean_photo(blob, px)
            file = photo_file_name(name, ext)
            folder = self.folder("photos")
            folder.mkdir(parents=True, exist_ok=True)
            (folder / file).write_bytes(small)
            return {"file": file, "bytes": len(small)}

        return await self.hass.async_add_executor_job(keep)

    def incomplete(self) -> list[tuple[str, dict[str, Any]]]:
        """Sketchfab models stored cut off (a download read only partly, before 0.0.21) (blocking)."""
        out = []
        for asset_id, meta in self._custom_index().items():
            path = self.root / "custom" / f"{asset_id}.glb"
            if meta.get("source") != "sketchfab" or not meta.get("uid") or not path.exists():
                continue
            head = path.read_bytes()[:12]
            if len(head) < 12 or struct.unpack_from("<I", head, 8)[0] != path.stat().st_size:
                out.append((asset_id, meta))
        return out

    async def async_shrink_all(self) -> int:
        """Makes models kept before light (fewer triangles, smaller pictures), once; the bytes saved."""

        def shrink() -> int:
            index = self._custom_index()
            saved = 0
            for asset_id, meta in index.items():
                if meta.get("shrunk") == LIGHT:
                    continue
                path = self.root / "custom" / f"{asset_id}.glb"
                if path.exists():
                    blob = path.read_bytes()
                    # as much detail as was chosen for it, if anything was
                    small = _shrunk(blob, meta.get("detail", MAX_TRIANGLES))
                    if len(small) < len(blob):
                        path.write_bytes(small)
                        meta.update(bytes=len(small), original_bytes=meta.get("original_bytes", len(blob)))
                        saved += len(blob) - len(small)
                    meta.setdefault("original_triangles", triangle_count(blob))
                    meta["triangles"] = triangle_count(small)
                meta["shrunk"] = LIGHT
                # (written after each, so a restart halfway keeps what is done)
                self._index_path.write_text(json.dumps(index, indent=1))
            return saved

        saved = await self.hass.async_add_executor_job(shrink)
        if saved:
            _LOGGER.info("Made downloaded models lighter (fewer triangles, smaller pictures): %.1f MB saved", saved / 1e6)
        return saved

    async def async_custom_delete(self, asset_id: str) -> None:
        if not ID.match(asset_id):
            raise AssetError("Not a model id")

        def remove() -> None:
            (self.root / "custom" / f"{asset_id}.glb").unlink(missing_ok=True)
            index = self._custom_index()
            if index.pop(asset_id, None) is not None:
                self._index_path.write_text(json.dumps(index, indent=1))

        await self.hass.async_add_executor_job(remove)

    # ----- clean-up: by itself -----

    def _unused(self, used: dict[str, set[str]]) -> list[dict[str, Any]]:
        """What was downloaded but no house uses (blocking): Poly Haven models and textures, and
        Sketchfab models. Own uploads are never on it (they cannot be downloaded again), nor
        what was fetched just now (an editor may be about to save it)."""
        out: list[dict[str, Any]] = []
        fresh = time.time() - UNUSED_GRACE
        for kind in ("polyhaven", "textures"):
            base = self.folder(kind)
            for path in sorted(base.iterdir()) if base.is_dir() else []:
                if path.is_dir() and ID.match(path.name) and path.name not in used[kind] and path.stat().st_mtime < fresh:
                    out.append({"kind": kind, "id": path.name})
        for asset_id, meta in self._custom_index().items():
            path = self.root / "custom" / f"{asset_id}.glb"
            if meta.get("source") != "sketchfab" or asset_id in used["custom"] or (path.exists() and path.stat().st_mtime >= fresh):
                continue
            out.append({"kind": "custom", "id": asset_id})
        return out

    async def async_sweep(self, models: list[Any]) -> list[dict[str, Any]]:
        """Notes what no house uses, and removes what has stayed unused for a week (so an undo
        or an unsaved draft still finds it); what was removed."""
        used: dict[str, set[str]] = {"polyhaven": set(), "textures": set(), "custom": set()}
        for model in models:
            for kind, ids in asset_refs(model).items():
                used[kind] |= ids
        unused = await self.hass.async_add_executor_job(self._unused, used)
        marks = await self._unused_store.async_load() or {}
        now = time.time()
        # the marks of what is used again go; new ones start now
        marks = {f"{a['kind']}:{a['id']}": marks.get(f"{a['kind']}:{a['id']}", now) for a in unused}
        gone = [a for a in unused if now - marks[f"{a['kind']}:{a['id']}"] >= UNUSED_KEEP]

        def remove() -> None:
            for a in gone:
                if a["kind"] != "custom":
                    shutil.rmtree(self.folder(a["kind"]) / a["id"], ignore_errors=True)

        await self.hass.async_add_executor_job(remove)
        for a in gone:
            if a["kind"] == "custom":
                await self.async_custom_delete(a["id"])
            marks.pop(f"{a['kind']}:{a['id']}", None)
        await self._unused_store.async_save(marks)
        if gone:
            _LOGGER.info("Removed %d downloaded models and textures no house has used for a week", len(gone))
        return gone


REF = re.compile(r"^(polyhaven|custom):([A-Za-z0-9_-]{1,80})$")


def asset_refs(model: Any) -> dict[str, set[str]]:
    """Every downloaded or uploaded asset a house model names, wherever it does: Poly Haven
    models (furniture `model:`), Poly Haven textures (any finish: floors, walls, roofs, pieces…)
    and the house's own models (`custom:`)."""
    found: dict[str, set[str]] = {"polyhaven": set(), "textures": set(), "custom": set()}

    def walk(value: Any, key: str | None) -> None:
        if isinstance(value, dict):
            for k, v in value.items():
                walk(v, k)
        elif isinstance(value, list):
            for v in value:
                walk(v, key)
        elif isinstance(value, str) and (m := REF.match(value)):
            kind, asset_id = m.groups()
            found["custom" if kind == "custom" else "polyhaven" if key == "model" else "textures"].add(asset_id)

    walk(model, None)
    return found


def polyhaven_refs(model: dict[str, Any]) -> set[str]:
    """The Poly Haven models a house model uses."""
    return asset_refs(model)["polyhaven"]


def texture_refs(model: dict[str, Any]) -> set[str]:
    """The Poly Haven textures a house model uses (any finish)."""
    return asset_refs(model)["textures"]


def _shrunk(blob: bytes, detail: int = MAX_TRIANGLES) -> bytes:
    """The .glb with at most about `detail` triangles (0: all) and its pictures scaled down,
    still a valid model; else as it was."""
    try:
        small = shrink_glb(simplify_glb(blob, detail) if detail else blob, MAX_PX)
        check_glb(small)
    except Exception as err:  # noqa: BLE001 - a model that can't be shrunk is kept as it is
        _LOGGER.debug("Model kept as it is: %s", err)
        return blob
    return small
