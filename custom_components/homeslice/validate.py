"""The house file's rules, in Python: what the editor checks (frontend/model/expand.ts),
so a house saved through the API or by an AI assistant is checked the same way.

The rules, their order and their messages follow expand.ts exactly; a test runs both on
the same cases (tests/validation_cases.json) so they can't drift apart. Only geometry
the editor merely warns about (e.g. a façade window with no room behind it) is left out.
"""

from __future__ import annotations

import json
import math
import re
import unicodedata
from datetime import date
from functools import cache
from pathlib import Path
from typing import Any

MISSING: Any = object()
"""A key that isn't there (JavaScript's undefined), unlike an explicit null."""

TEXTURE_REF = re.compile(r"^(polyhaven:[A-Za-z0-9_-]+|photo:[A-Za-z0-9][A-Za-z0-9_.-]*\.(jpe?g|png|webp)(@(?!0*\.?0*$)[0-9]+(\.[0-9]+)?)?)$")
FLOOR_HINT = "a floor finish like wood, oak_herringbone or tile_white (see the catalogue), polyhaven:<texture> or photo:<file>@<metres>"
BLIND_STYLES = ["roller", "venetian"]
COVER_STYLES = ["roller", "venetian"]
ROOF_HINT = "a roof covering like roof_clay, roof_slate or roof_metal (see the catalogue), polyhaven:<texture> or photo:<file>@<metres>"
WALL_HINT = "a wall finish like paint_white, acoustic_oak or brick_red (see the catalogue), polyhaven:<texture> or photo:<file>@<metres>"
MODEL_REF = re.compile(r"^(builtin|(kenney|polyhaven|custom|modern|piece):[A-Za-z0-9_-]+)$")
LIGHT_TYPES = ["lamp", "spot", "strip", "indirect"]
SIDES = ["north", "south", "east", "west"]
ROOM_READINGS = ["temperature", "humidity", "carbon_dioxide", "pm25", "volatile_organic_compounds", "illuminance"]
ENERGY_KINDS = ["solar", "battery", "grid", "inverter", "device"]


DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]


def season_spec(spec: Any, seasons: list[str]) -> bool:
    """A season's name or days of the year as "MM-DD/MM-DD" (frontend/model/seasons.ts)."""
    if not isinstance(spec, str):
        return False
    if spec in seasons:
        return True
    m = re.fullmatch(r"(\d\d)-(\d\d)/(\d\d)-(\d\d)", spec)
    if not m:
        return False
    a, b, c, d = (int(x) for x in m.groups())
    return all(1 <= mo <= 12 and 1 <= da <= DAYS_IN_MONTH[mo - 1] for mo, da in ((a, b), (c, d)))


@cache
def catalog() -> dict[str, Any]:
    """Furniture types, models and kinds (written from the frontend by scripts/catalog.mjs)."""
    return json.loads((Path(__file__).parent / "catalog.json").read_text(encoding="utf-8"))


# ----- JavaScript's semantics, so values and messages come out the same -----


def get(obj: Any, key: Any) -> Any:
    if isinstance(obj, dict):
        return obj.get(key, MISSING)
    if isinstance(obj, list) and isinstance(key, int) and 0 <= key < len(obj):
        return obj[key]
    return MISSING


def nullish(value: Any, default: Any) -> Any:
    """`value ?? default`"""
    return default if value is MISSING or value is None else value


def truthy(v: Any) -> bool:
    if v is MISSING or v is None or v is False:
        return False
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return v != 0 and not math.isnan(v)
    if isinstance(v, str):
        return v != ""
    return True


def num(v: Any) -> float:
    """A value as JavaScript compares it with a number (NaN if it can't be one)."""
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    if isinstance(v, (int, float)):
        return float(v)
    if v is None:
        return 0.0
    if isinstance(v, str):
        try:
            return float(v.strip() or 0)
        except ValueError:
            return math.nan
    return math.nan


def is_num(v: Any) -> bool:
    """`typeof v === "number"`"""
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def js_num(x: float) -> str:
    if math.isnan(x):
        return "NaN"
    if math.isinf(x):
        return "Infinity" if x > 0 else "-Infinity"
    if float(x).is_integer() and abs(x) < 1e21:
        return str(int(x))
    return repr(float(x))


def text(v: Any) -> str:
    """`${v}` in a template string."""
    if v is MISSING:
        return "undefined"
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if is_num(v):
        return js_num(v)
    if isinstance(v, str):
        return v
    if isinstance(v, list):
        return ",".join("" if x is None or x is MISSING else text(x) for x in v)
    return "[object Object]"


def stringify(v: Any) -> str:
    """`JSON.stringify(v)` (undefined becomes "undefined")."""
    if v is MISSING:
        return "undefined"
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if is_num(v):
        return js_num(v) if math.isfinite(v) else "null"
    if isinstance(v, str):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, list):
        return "[" + ",".join("null" if x is MISSING else stringify(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ",".join(f"{json.dumps(str(k), ensure_ascii=False)}:{stringify(x)}" for k, x in v.items() if x is not MISSING) + "}"
    return "null"


def join(values: Any, sep: str = ", ") -> str:
    """`values.join(sep)`: missing values become empty text."""
    return sep.join("" if v is None or v is MISSING else text(v) for v in values)


def fixed(x: float, digits: int) -> str:
    """`x.toFixed(digits)`"""
    return f"{x:.{digits}f}"


def items(v: Any) -> list[Any]:
    """`(v ?? [])` for a forEach: a list, else nothing."""
    return v if isinstance(v, list) else []


def slug(t: str) -> str:
    s = unicodedata.normalize("NFKD", t.lower())
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return s or "item"


# ----- the rules -----



# ----- the house book's info on a piece, room or door/window (frontend/model/info.ts) -----

PHOTO = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*\.(jpe?g|png|webp)$", re.IGNORECASE)
LINK = re.compile(r"^https?://\S+$")


def is_year_day(v: Any) -> bool:
    """A day of the year, "MM-DD" (11-01: 1 November)."""
    m = re.fullmatch(r"(\d\d)-(\d\d)", v) if isinstance(v, str) else None
    if not m:
        return False
    mo, da = int(m.group(1)), int(m.group(2))
    return 1 <= mo <= 12 and 1 <= da <= DAYS_IN_MONTH[mo - 1]


def is_every(v: Any) -> bool:
    """How often: 10d, 2w, 6mo, 1y, or a day of the year."""
    return (isinstance(v, str) and re.fullmatch(r"[1-9]\d*(d|w|mo|y)", v) is not None) or is_year_day(v)


def is_date(v: Any) -> bool:
    """A calendar day, "YYYY-MM-DD"; YAML's own dates too (Home Assistant reads YAML 1.1)."""
    if isinstance(v, date):
        return True
    m = re.fullmatch(r"(\d{4})-(\d\d)-(\d\d)", v) if isinstance(v, str) else None
    if not m:
        return False
    y, mo, da = (int(x) for x in m.groups())
    leap = (y % 4 == 0 and y % 100 != 0) or y % 400 == 0
    return 1 <= mo <= 12 and 1 <= da <= (28 if mo == 2 and not leap else DAYS_IN_MONTH[mo - 1])


def info_error(raw: Any, path: str, seasons: list[str]) -> tuple[str, str] | None:
    """The first thing wrong with a piece's, room's or door's info: (path, message), or None."""
    if raw is MISSING:
        return None
    p = f"{path}.info"
    if not isinstance(raw, dict):
        return p, "info must be a mapping: name, note, photos, links, facts, tasks, private."
    name = get(raw, "name")
    if name is not MISSING and not isinstance(name, str):
        return f"{p}.name", "name must be text."
    note = get(raw, "note")
    if note is not MISSING and not isinstance(note, str):
        return f"{p}.note", "note must be text."
    notes = get(raw, "notes")
    if notes is not MISSING:
        if not isinstance(notes, list):
            return f"{p}.notes", "notes must be a list of {title, text, when, during, private}."
        for k, n in enumerate(notes):
            np = f"{p}.notes[{k}]"
            ntext = get(n, "text")
            if not (isinstance(n, dict) and isinstance(ntext, str) and ntext.strip()):
                return np, "A note needs text."
            ntitle = get(n, "title")
            if ntitle is not MISSING and not isinstance(ntitle, str):
                return f"{np}.title", "title must be text."
            nwhen = get(n, "when")
            if nwhen is not MISSING and not (isinstance(nwhen, str) and "." in nwhen):
                return f"{np}.when", "when must be an entity id, e.g. binary_sensor.basement_leak."
            nduring = get(n, "during")
            if nduring is not MISSING and not season_spec(nduring, seasons):
                return f"{np}.during", f'during must be a season ({", ".join(seasons)}) or days of the year like "12-01/01-06".'
            nprivate = get(n, "private")
            if nprivate is not MISSING and not isinstance(nprivate, bool):
                return f"{np}.private", "private must be true or false."
    photos = get(raw, "photos")
    if photos is not MISSING and not (isinstance(photos, list) and all(isinstance(f, str) and PHOTO.match(f) for f in photos)):
        return f"{p}.photos", "photos must be a list of picture file names, e.g. [valve.jpg]."
    links = get(raw, "links")
    if links is not MISSING:
        if not isinstance(links, list):
            return f"{p}.links", "links must be a list of {title, url}."
        for k, link in enumerate(links):
            url, title = get(link, "url"), get(link, "title")
            if not (isinstance(link, dict) and isinstance(url, str) and LINK.match(url) and (title is MISSING or isinstance(title, str))):
                return f"{p}.links[{k}]", "A link needs url: https://… and may have a title."
    facts = get(raw, "facts")
    # (YAML 1.1 reads 2019-04-01 as a date: a fact like any other)
    if facts is not MISSING and not (isinstance(facts, dict) and all(isinstance(v, (str, int, float, bool, date)) for v in facts.values())):
        return f"{p}.facts", "facts must give a text or number for each name, e.g. {model: X200, installed: 2019-04}."
    tasks = get(raw, "tasks")
    if tasks is not MISSING:
        if not isinstance(tasks, list):
            return f"{p}.tasks", "tasks must be a list of {task, steps, every or date}."
        for k, t in enumerate(tasks):
            tp = f"{p}.tasks[{k}]"
            task = get(t, "task")
            if not (isinstance(t, dict) and isinstance(task, str) and task.strip()):
                return tp, "A task needs task: what to do."
            steps = get(t, "steps")
            if steps is not MISSING and not isinstance(steps, str):
                return f"{tp}.steps", "steps must be text."
            every, when = get(t, "every"), get(t, "date")
            if (every is MISSING) == (when is MISSING):
                return tp, "A task needs either every (how often) or date (once)."
            if every is not MISSING and not is_every(every):
                return f"{tp}.every", "every must be 1y, 6mo, 2w, 10d or a day of the year like 11-01."
            if when is not MISSING and not is_date(when):
                return f"{tp}.date", "date must be a day like 2027-05-01."
    private = get(raw, "private")
    if private is not MISSING and not isinstance(private, bool):
        return f"{p}.private", "private must be true or false."
    return None


def _detail_ok(d: Any) -> bool:
    """An energy item's detail: an entity id, or {entity: <id>, name: …}."""
    if isinstance(d, str):
        return "." in d
    return isinstance(d, dict) and isinstance(d.get("entity"), str) and "." in d["entity"]

def bad_look(opening: Any, path: str, err: Any) -> bool:
    """Reports what is wrong with how a door or window is dressed (its design, colour, head, shutters)."""
    lists = catalog()
    for key, may in (("design", lists["opening_design_names"]), ("color", lists["opening_colors"]), ("head", lists["opening_heads"]), ("shutters", lists["opening_colors"])):
        value = get(opening, key)
        if value is not MISSING and (not isinstance(value, str) or value not in may):
            err(f"{path}.{key}", f"{key} must be one of {', '.join(may)}, got {stringify(value)}.")
            return True
    return False


def validate(house: Any) -> list[dict[str, str]]:
    """The house file's issues: [{severity: error|warning, path, message}]."""
    issues: list[dict[str, str]] = []

    def err(path: str, message: str) -> None:
        issues.append({"severity": "error", "path": path, "message": message})

    def warn(path: str, message: str) -> None:
        issues.append({"severity": "warning", "path": path, "message": message})

    if not isinstance(house, dict):
        err("", "The house file is empty or not a mapping.")
        return issues
    h = house
    if get(h, "schema") != 2 or isinstance(get(h, "schema"), bool):
        err("schema", f"Unsupported schema {stringify(get(h, 'schema'))}; expected 2.")
    levels_in = get(h, "levels")
    if not isinstance(levels_in, list) or not levels_in:
        err("levels", "A house needs at least one level.")
        return issues

    grid = get(h, "grid")

    def coord(c: Any, axis: str, path: str) -> float:
        if is_num(c):
            return float(c)
        axis_grid = get(grid, axis)
        v = get(axis_grid, c) if isinstance(c, str) else MISSING
        if v is MISSING:
            known = list(axis_grid.keys()) if isinstance(axis_grid, dict) else []
            err(path, f'Unknown grid {axis} axis "{text(c)}"' + (f" (known: {', '.join(known)})." if known else "; no grid defined."))
            return 0.0
        return num(v)

    def shape(s: Any, path: str) -> list[tuple[float, float]] | None:
        if not truthy(s):
            return None
        rect = get(s, "rect")
        polygon = get(s, "polygon")
        if truthy(rect) and truthy(polygon):
            warn(path, "Both rect and polygon given; using polygon.")
        if truthy(polygon):
            if not isinstance(polygon, list) or len(polygon) < 3:
                err(f"{path}.polygon", "A polygon needs at least 3 points.")
                return None
            pts = []
            for i, p in enumerate(polygon):
                x, y = get(p, 0), get(p, 1)
                pts.append((coord(x, "x", f"{path}.polygon[{i}]"), coord(y, "y", f"{path}.polygon[{i}]")))
            area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))) / 2
            if abs(area) < 1e-6:
                err(f"{path}.polygon", "The polygon has no area (points on one line?).")
                return None
            return curved(s, pts, path)
        if truthy(rect):
            x, y, w, d = (get(rect, i) for i in range(4))
            if not (num(w) > 0 and num(d) > 0):
                err(f"{path}.rect", f"Width and depth must be positive, got {text(w)} × {text(d)}.")
                return None
            x0, y0 = coord(x, "x", f"{path}.rect"), coord(y, "y", f"{path}.rect")
            return curved(s, [(x0, y0), (x0 + num(w), y0), (x0 + num(w), y0 + num(d)), (x0, y0 + num(d))], path)
        return None

    def curved(s: Any, pts: list[tuple[float, float]], path: str) -> list[tuple[float, float]] | None:
        """Checks a shape's curved edges (the editor bends them; corners stay the same here)."""
        curves = get(s, "curves")
        if curves is MISSING:
            return pts
        if not isinstance(curves, list):
            err(f"{path}.curves", "curves must be a list of {edge, bulge}.")
            return None
        for i, c in enumerate(curves):
            edge = get(c, "edge")
            if not (isinstance(edge, int) and not isinstance(edge, bool) and 0 <= edge < len(pts)):
                err(f"{path}.curves[{i}]", f"edge must be a corner number from 0 to {len(pts) - 1}.")
                return None
            a, b = pts[edge], pts[(edge + 1) % len(pts)]
            half = math.hypot(b[0] - a[0], b[1] - a[1]) / 2
            bulge = get(c, "bulge")
            if not (is_num(bulge) and abs(bulge) <= half + 1e-9):
                err(f"{path}.curves[{i}]", f"bulge must be metres, at most half the edge ({text(round(half * 100) / 100)}).")
                return None
        return pts

    def bbox(pts: list[tuple[float, float]]) -> tuple[tuple[float, float], tuple[float, float]]:
        xs = [p[0] for p in pts] or [0.0]
        ys = [p[1] for p in pts] or [0.0]
        return (min(xs), min(ys)), (max(xs), max(ys))

    furniture_types = catalog()["furniture_types"]
    opening_types = catalog()["opening_types"]
    # outline: auto (each level's follows its rooms; the house's is the lowest level's)
    auto_house = get(h, "outline") == "auto"
    house_outline: Any = None if auto_house else shape(get(h, "outline"), "outline")
    waiting: list[str] = []
    floor_finishes = catalog()["floor_finishes"]
    wall_finishes = catalog()["wall_finishes"]
    seasons = catalog()["seasons"]

    def finish_ok(v: Any, allowed: list[str]) -> bool:
        return isinstance(v, str) and (v in allowed or bool(TEXTURE_REF.match(v)))

    facade = get(h, "facade")
    if facade is not MISSING and not finish_ok(facade, wall_finishes):
        err("facade", f"facade must be {WALL_HINT}, got {stringify(facade)}.")

    def check_info(raw: Any, path: str) -> None:
        """A broken info is reported, never its owner (expand.ts leaves the info out)."""
        problem = info_error(raw, path, catalog()["seasons"])
        if problem:
            err(*problem)

    def check_ground(ri: Any, rp: str) -> None:
        """A garden's terrain: a height per corner (as the room's corners are written), points inside."""
        gi = get(ri, "ground")
        if gi is MISSING:
            return
        polygon = get(ri, "polygon")
        count = len(polygon) if truthy(polygon) and isinstance(polygon, list) else 4

        def is_height(v: Any) -> bool:
            return is_num(v) and math.isfinite(v)

        corners = get(gi, "corners") if isinstance(gi, dict) else MISSING
        if nullish(get(ri, "kind"), "room") != "outdoor":
            err(f"{rp}.ground", "ground is for gardens (kind: outdoor).")
        elif not isinstance(gi, dict):
            err(f"{rp}.ground", "ground must be {corners: [heights], points: [{at, height}]}.")
        elif corners is not MISSING and not (isinstance(corners, list) and len(corners) == count and all(is_height(c) for c in corners)):
            err(f"{rp}.ground.corners", f"corners must be one height per corner of the room ({count}), in metres.")
        else:
            points = get(gi, "points")
            if points is not MISSING and not isinstance(points, list):
                err(f"{rp}.ground.points", "points must be a list of {at: [x, y], height}.")
                return
            for k, pt in enumerate(points if isinstance(points, list) else []):
                at = get(pt, "at")
                if not (isinstance(pt, dict) and isinstance(at, list) and len(at) == 2 and all(is_height(v) for v in at) and is_height(get(pt, "height"))):
                    err(f"{rp}.ground.points.{k}", "A ground point needs at: [x, y] (metres from the room's north-west corner) and height (metres).")
                    break
                reach = get(pt, "reach")
                if reach is not MISSING and not (is_height(reach) and reach > 0):
                    err(f"{rp}.ground.points.{k}.reach", "reach must be metres (more than 0).")
                    break

    def check_furniture(list_in: Any, rp: str) -> None:
        for j, fi in enumerate(items(list_in)):
            fp = f"{rp}.furniture.{j}"
            ftype = get(fi, "type")
            definition = furniture_types.get(ftype) if isinstance(ftype, str) else None
            if not definition:
                err(fp, f"type must be one of {', '.join(furniture_types)}, got {stringify(ftype)}.")
                continue
            line = get(fi, "line")
            if line is not MISSING:
                if ftype not in ("hedge", "fence", "garden_path", "water"):
                    err(fp, f"line is for hedges, fences, paths and streams (type hedge, fence, garden_path or water), got {stringify(ftype)}.")
                    continue
                if not (
                    isinstance(line, list)
                    and len(line) >= 2
                    and all(isinstance(q, list) and len(q) == 2 and all(is_num(n) and math.isfinite(n) for n in q) for q in line)
                ):
                    err(f"{fp}.line", "line must be at least two points [[x, y], [x, y], …], metres from the room's north-west corner.")
                    continue
                close = next((k for k in range(1, len(line)) if math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]) < 0.2), 0)
                if close:
                    err(f"{fp}.line.{close}", "line's points must be at least 0.2 m apart.")
                    continue
            area = get(fi, "area")
            if area is not MISSING:
                if line is not MISSING:
                    err(fp, "A piece has line or area, not both.")
                    continue
                if ftype not in ("water", "flower_bed", "garden_path"):
                    err(fp, f"area is for ponds, pools, flower beds and paths (type water, flower_bed or garden_path), got {stringify(ftype)}.")
                    continue
                if not (
                    isinstance(area, list)
                    and len(area) >= 3
                    and all(isinstance(q, list) and len(q) == 2 and all(is_num(n) and math.isfinite(n) for n in q) for q in area)
                ):
                    err(f"{fp}.area", "area must be at least three corners [[x, y], [x, y], [x, y], …], metres from the room's north-west corner.")
                    continue
                close = next((k for k in range(1, len(area)) if math.hypot(area[k][0] - area[k - 1][0], area[k][1] - area[k - 1][1]) < 0.2), 0)
                if close:
                    err(f"{fp}.area.{close}", "area's corners must be at least 0.2 m apart.")
                    continue
                twice = sum(area[k][0] * area[(k + 1) % len(area)][1] - area[(k + 1) % len(area)][0] * area[k][1] for k in range(len(area)))
                if abs(twice) / 2 < 0.04:
                    err(f"{fp}.area", "The area has no room inside (corners on one line?).")
                    continue
            smooth = get(fi, "smooth")
            if smooth is not MISSING and not isinstance(smooth, bool):
                err(fp, "smooth must be true or false.")
                continue
            at = get(fi, "at")
            if not isinstance(at, list) or len(at) != 2:
                err(fp, "at must be [metres east, metres south] of the room's north-west corner (the piece's centre).")
                continue
            size = nullish(get(fi, "size"), definition["size"])
            if not (num(get(size, 0)) > 0 and num(get(size, 1)) > 0):
                err(fp, "size must be [width, depth] in metres.")
                continue
            mount = nullish(get(fi, "mount"), definition.get("mount", "floor"))
            if mount not in ("floor", "wall", "ceiling"):
                err(fp, f"mount must be floor, wall or ceiling, got {stringify(get(fi, 'mount'))}.")
                continue
            height = get(fi, "height")
            if height is not MISSING and not (is_num(height) and height > 0):
                err(fp, "height must be in metres.")
                continue
            elevation = get(fi, "elevation")
            if elevation is not MISSING and not (is_num(elevation) and elevation >= 0):
                err(fp, "elevation must be metres above the floor.")
                continue
            model = get(fi, "model")
            if model is not MISSING and not (isinstance(model, str) and MODEL_REF.match(model)):
                err(fp, f"model must be modern:<kind>, polyhaven:<id>, custom:<id>, piece:<id> or builtin, got {stringify(model)}.")
                continue
            if isinstance(model, str) and model.startswith("piece:") and model[6:] not in piece_ids:
                err(fp, f"model {model} names no piece in pieces (pieces: {', '.join(piece_ids) or 'none'}).")
                continue
            finish = get(fi, "finish")
            if finish is not MISSING and not isinstance(finish, str):
                err(fp, "finish must be a name like oak, white or grey.")
                continue
            accent = get(fi, "accent")
            if accent is not MISSING and not isinstance(accent, str):
                err(fp, "accent must be a name like black, brass or oak.")
                continue
            options = get(fi, "options")
            if options is not MISSING and not (isinstance(options, dict) and all(isinstance(o, str) or is_num(o) for o in options.values())):
                err(fp, "options must name a choice (or give a number) per option, e.g. {handle: knob}.")
                continue
            readings = get(fi, "readings")
            if readings is not MISSING and not (isinstance(readings, list) and all(isinstance(r, str) and "." in r for r in readings)):
                err(fp, "readings must be a list of entity ids, e.g. [sensor.car_battery].")
                continue
            visible_when = get(fi, "visible_when")
            if visible_when is not MISSING and not (isinstance(visible_when, str) and "." in visible_when):
                err(fp, "visible_when must be an entity id, e.g. input_boolean.christmas.")
                continue
            visible_during = get(fi, "visible_during")
            if visible_during is not MISSING and not season_spec(visible_during, seasons):
                err(fp, f'visible_during must be a season ({", ".join(seasons)}) or days of the year like "12-01/01-06".')
                continue
            picture = get(fi, "picture")
            if picture is not MISSING and not (isinstance(picture, str) and PHOTO.match(picture)):
                err(fp, "picture must be a picture file name, e.g. holiday.jpg.")
                continue
            tiles = get(fi, "tiles")
            if tiles is not MISSING and not (
                isinstance(tiles, list) and 0 < len(tiles) <= 200
                and all(isinstance(t, list) and len(t) == 2 and all(is_num(n) and n == int(n) and abs(n) <= 500 for n in t) for t in tiles)
            ):
                err(fp, "tiles must be a list of [column, row] in whole numbers (1–200 tiles), e.g. [[0, 0], [1, 0]].")
                continue
            text = get(fi, "text")
            if text is not MISSING and not (isinstance(text, str) and text.strip() and len(text) <= 40):
                err(fp, "text must be what the sign says, at most 40 characters.")
                continue
            check_info(get(fi, "info"), fp)

    def check_dormers(list_in: Any, path: str) -> None:
        for i, d in enumerate(items(list_in)):
            dp = f"{path}.{i}"
            if get(d, "side") not in SIDES or not is_num(get(d, "at")):
                err(dp, "A dormer needs side (north, south, east or west) and at (metres along the ridge).")
                continue
            width = get(d, "width")
            if width is not MISSING and not (is_num(width) and 0.5 <= width <= 6):
                err(f"{dp}.width", "width must be in metres (0.5–6).")
                continue
            dshape = get(d, "shape")
            if dshape is not MISSING and dshape not in ("gable", "shed"):
                err(f"{dp}.shape", "shape must be gable or shed.")

    def check_windows(list_in: Any, path: str) -> None:
        for i, w in enumerate(items(list_in)):
            wp = f"{path}.{i}"
            if get(w, "side") not in SIDES or not is_num(get(w, "at")):
                err(wp, "A roof window needs side (north, south, east or west) and at (metres along the ridge).")
                continue
            bad = False
            for k, lo, hi in (("up", 0, 20), ("width", 0.3, 3), ("height", 0.3, 3)):
                v = get(w, k)
                if v is not MISSING and not (is_num(v) and lo <= v <= hi):
                    err(f"{wp}.{k}", f"{k} must be in metres ({text(lo)}–{text(hi)}).")
                    bad = True
                    break
            if bad:
                continue
            cover = get(w, "cover")
            if cover is not MISSING and not (isinstance(cover, str) and cover.startswith("cover.")):
                err(f"{wp}.cover", "cover must be a cover entity, e.g. cover.….")
                continue
            contact = get(w, "contact")
            if contact is not MISSING and not (isinstance(contact, str) and "." in contact):
                err(f"{wp}.contact", "contact must be an entity id, e.g. binary_sensor.….")

    roof_shapes = ("gable", "hip", "shed", "flat")

    # the house's own pieces
    piece_ids: list[str] = []
    shapes = ("box", "cylinder", "taper", "sphere")

    def size3(v: Any) -> bool:
        return isinstance(v, list) and len(v) == 3 and all(is_num(x) and 0 < x < 50 for x in v)

    for i, pi in enumerate(items(get(h, "pieces"))):
        pid = get(pi, "id")
        pp = f"pieces[{text(nullish(pid, i))}]"
        if not (isinstance(pid, str) and re.match(r"^[A-Za-z0-9_-]+$", pid)):
            err(pp, "A piece needs an id of letters, digits, _ and -.")
            continue
        if pid in piece_ids:
            err(pp, f'Duplicate piece id "{pid}".')
            continue
        if not size3(get(pi, "size")):
            err(f"{pp}.size", "size must be [width, depth, height] in metres.")
            continue
        parts = get(pi, "parts")
        if not isinstance(parts, list) or not parts:
            err(f"{pp}.parts", "A piece needs parts: a list of shapes.")
            continue
        bad = False
        for j, part in enumerate(parts):
            qp = f"{pp}.parts[{j}]"
            if get(part, "shape") not in shapes:
                err(qp, f"shape must be one of {', '.join(shapes)}, got {stringify(get(part, 'shape'))}.")
            elif not size3(get(part, "size")):
                err(f"{qp}.size", "size must be [width, depth, height] in metres.")
            elif (at := get(part, "at")) is not MISSING and not (isinstance(at, list) and len(at) == 3 and all(is_num(x) for x in at)):
                err(f"{qp}.at", "at must be [metres right, towards the front, up] from the piece's bottom centre.")
            elif (finish := get(part, "finish")) is not MISSING and not isinstance(finish, str):
                err(f"{qp}.finish", "finish must be a name like oak or a colour like #c9a47c.")
            else:
                continue
            bad = True
            break
        if not bad:
            piece_ids.append(pid)

    parts: list[tuple[str, str, Any]] = []
    whole: dict[str, Any] = {}
    level_ids: set[Any] = set()
    levels: list[dict[str, Any]] = []
    for index, li in enumerate(levels_in):
        lid = get(li, "id")
        lp = f"levels.{text(nullish(lid, index))}"
        if not truthy(lid):
            err(lp, "Every level needs an id.")
        if not isinstance(lid, (dict, list)) and lid in level_ids:
            err(lp, f'Duplicate level id "{text(lid)}".')
        if not isinstance(lid, (dict, list)):
            level_ids.add(lid)
        level_name = get(li, "display_name")
        if level_name is not MISSING and not (isinstance(level_name, str) and level_name.strip()):
            err(f"{lp}.display_name", 'display_name must be the text on the floor\'s button (a number in quotes: "2").')

        room_ids: list[Any] = []
        has_indoor = False
        for i, ri in enumerate(items(get(li, "rooms"))):
            rid = get(ri, "id")
            rp = f"{lp}.rooms.{text(nullish(rid, i))}"
            if not truthy(rid):
                err(rp, "Every room needs an id.")
                continue
            if get(ri, "kind") != "void":
                whole[f"{text(lid)}/{text(rid)}"] = get(ri, "part_of")
            if get(ri, "part_of") is not MISSING:
                parts.append((text(lid), text(rid), get(ri, "part_of")))
            if rid in room_ids:
                err(rp, f'Duplicate room id "{text(rid)}" on this level.')
            else:
                room_ids.append(rid)
            polygon = shape(ri, rp)
            if not polygon:
                if not truthy(get(ri, "rect")) and not truthy(get(ri, "polygon")):
                    err(rp, "A room needs rect: [x, y, width, depth] or polygon: [[x, y], …].")
                continue
            if get(ri, "kind") != "outdoor":
                has_indoor = True
            floor = get(ri, "floor")
            if floor is not MISSING and not finish_ok(floor, floor_finishes):
                err(f"{rp}.floor", f"floor must be {FLOOR_HINT}, got {stringify(floor)}.")
            wall = get(ri, "wall")
            if wall is not MISSING and not finish_ok(wall, wall_finishes):
                err(f"{rp}.wall", f"wall must be {WALL_HINT}, got {stringify(wall)}.")
            wall_sides = get(ri, "wall_sides")
            if wall_sides is not MISSING:
                if not isinstance(wall_sides, dict) or not wall_sides:
                    if not isinstance(wall_sides, dict):
                        err(f"{rp}.wall_sides", "wall_sides must map sides to finishes, e.g. {north: acoustic_oak}.")
                else:
                    for side, v in wall_sides.items():
                        if side not in SIDES:
                            err(f"{rp}.wall_sides", f'Unknown side "{text(side)}" (north, south, east or west).')
                        elif not finish_ok(v, wall_finishes):
                            err(f"{rp}.wall_sides.{text(side)}", f"A wall side must be {WALL_HINT}, got {stringify(v)}.")
            railing = get(ri, "railing")
            if railing is not MISSING and railing not in ("glass", "metal", "wood"):
                err(f"{rp}.railing", f"railing must be glass, metal or wood, got {stringify(railing)}.")
            underfloor = get(ri, "underfloor")
            if underfloor is not MISSING and not (isinstance(underfloor, str) and "." in underfloor):
                err(f"{rp}.underfloor", "underfloor must be an entity id, e.g. climate.….")
            building = get(ri, "building")
            if building is not MISSING:
                bp = f"{rp}.building"
                broof, bpitch, bfinish, bthick, bfacade, bopen = (get(building, k) for k in ("roof", "pitch", "roof_finish", "thickness", "facade", "open")) if isinstance(building, dict) else (MISSING,) * 6
                if not isinstance(building, dict):
                    err(bp, "building must be a mapping, e.g. {roof: gable, pitch: 25, thickness: 0.12}.")
                elif broof is not MISSING and broof not in ("shed", "gable", "hip", "flat"):
                    err(f"{bp}.roof", f"roof must be shed, gable, hip or flat, got {stringify(broof)}.")
                elif bpitch is not MISSING and not (is_num(bpitch) and 0 <= bpitch <= 60):
                    err(f"{bp}.pitch", f"pitch is in degrees, 0 to 60; got {stringify(bpitch)}.")
                elif bfinish is not MISSING and not finish_ok(bfinish, catalog()["roof_finishes"]):
                    err(f"{bp}.roof_finish", f"roof_finish must be {ROOF_HINT}, got {stringify(bfinish)}.")
                elif bthick is not MISSING and not (is_num(bthick) and 0 < bthick < 1):
                    err(f"{bp}.thickness", f"thickness is in metres, e.g. 0.12; got {stringify(bthick)}.")
                elif bfacade is not MISSING and not finish_ok(bfacade, wall_finishes):
                    err(f"{bp}.facade", f"facade must be {WALL_HINT}, got {stringify(bfacade)}.")
                elif bopen is not MISSING and not isinstance(bopen, bool):
                    err(f"{bp}.open", f"open must be true or false, got {stringify(bopen)}.")
            for j, light in enumerate(items(get(ri, "lights"))):
                entity = get(light, "entity")
                if not isinstance(entity, str) or not entity.startswith("light."):
                    err(f"{rp}.lights.{j}", f"A light needs entity: light.…, got {stringify(entity)}.")
                    continue
                def point(v: Any) -> bool:
                    return isinstance(v, list) and len(v) == 2 and all(is_num(x) for x in v)

                at = get(light, "at")
                ltype = get(light, "type")
                spots = get(light, "spots")
                to = get(light, "to")
                height = get(light, "height")
                if at is not MISSING and not point(at):
                    err(f"{rp}.lights.{j}", "at must be [metres east, metres south] of the room's north-west corner.")
                elif ltype is not MISSING and ltype not in LIGHT_TYPES:
                    err(f"{rp}.lights.{j}.type", f"type must be {', '.join(LIGHT_TYPES)}, got {stringify(ltype)}.")
                elif spots is not MISSING and not (isinstance(spots, list) and all(point(p) for p in spots)):
                    err(f"{rp}.lights.{j}.spots", "spots must be a list of [metres east, metres south] of the room's north-west corner.")
                elif to is not MISSING and not point(to):
                    err(f"{rp}.lights.{j}.to", "to must be [metres east, metres south] of the room's north-west corner.")
                elif height is not MISSING and not (is_num(height) and 0 <= height <= 6):
                    err(f"{rp}.lights.{j}.height", "height must be metres above the floor (0–6).")
                elif (line := get(light, "line")) is not MISSING and ltype != "strip":
                    err(f"{rp}.lights.{j}.line", "line is for strips (type: strip).")
                elif line is not MISSING and not (
                    isinstance(line, list)
                    and len(line) >= 2
                    and all(isinstance(q, list) and len(q) == 2 and all(is_num(n) and math.isfinite(n) for n in q) for q in line)
                ):
                    err(f"{rp}.lights.{j}.line", "line must be at least two points [[x, y], [x, y], …], metres from the room's north-west corner.")
                elif line is not MISSING and (close := next((k for k in range(1, len(line)) if math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]) < 0.2), 0)):
                    err(f"{rp}.lights.{j}.line.{close}", "line's points must be at least 0.2 m apart.")
                elif (smooth := get(light, "smooth")) is not MISSING and not isinstance(smooth, bool):
                    err(f"{rp}.lights.{j}", "smooth must be true or false.")
                elif ltype == "strip" and line is MISSING and (at is MISSING or to is MISSING):
                    err(f"{rp}.lights.{j}", "A strip needs at and to (its two ends) or line (its points).")
                elif (group := get(light, "with")) is not MISSING and not (
                    isinstance(group, list) and all(isinstance(e, str) and e.startswith("light.") for e in group)
                ):
                    err(f"{rp}.lights.{j}.with", "with must be a list of light entities, e.g. [light.b, light.c].")
            for j, ci in enumerate(items(get(ri, "cameras"))):
                cp = f"{rp}.cameras.{j}"
                entity = get(ci, "entity")

                def in_range(v: Any, lo: float, hi: float) -> bool:
                    return v is MISSING or (is_num(v) and lo <= v <= hi)

                cat = get(ci, "at")
                motion = get(ci, "motion")
                if not isinstance(entity, str) or not entity.startswith("camera."):
                    err(cp, f"A camera needs entity: camera.…, got {stringify(entity)}.")
                elif not (isinstance(cat, list) and len(cat) == 2 and all(is_num(v) for v in cat)):
                    err(f"{cp}.at", "at must be [metres east, metres south] of the room's north-west corner.")
                elif not in_range(get(ci, "direction"), -360, 360):
                    err(f"{cp}.direction", "direction must be degrees clockwise from the plan's top (-360–360).")
                elif not in_range(get(ci, "fov"), 10, 360):
                    err(f"{cp}.fov", "fov must be degrees (10–360).")
                elif not in_range(get(ci, "range"), 0.5, 50):
                    err(f"{cp}.range", "range must be metres (0.5–50).")
                elif not in_range(get(ci, "height"), 0, 6):
                    err(f"{cp}.height", "height must be metres above the floor (0–6).")
                elif motion is not MISSING and not (isinstance(motion, str) and "." in motion):
                    err(f"{cp}.motion", "motion must be an entity id, e.g. binary_sensor.….")
            for j, di in enumerate(items(get(ri, "devices"))):
                dp = f"{rp}.devices.{j}"
                entity = get(di, "entity")
                at = get(di, "at")
                if not isinstance(entity, str) or "." not in entity:
                    err(dp, f"A device needs entity: any entity of it, e.g. switch.…, got {stringify(entity)}.")
                elif not (isinstance(at, list) and len(at) == 2 and all(is_num(v) for v in at)):
                    err(f"{dp}.at", "at must be [metres east, metres south] of the room's north-west corner.")
            check_furniture(get(ri, "furniture"), rp)
            for j, w in enumerate(items(get(ri, "roof_windows"))):
                wp = f"{rp}.roof_windows.{j}"
                at = get(w, "at")
                if not (isinstance(at, list) and len(at) == 2 and all(is_num(v) for v in at)):
                    err(wp, "A roof window needs at: [metres east, metres south] of the room's north-west corner.")
                    break
                bad = next((k for k in ("width", "height") if (v := get(w, k)) is not MISSING and not (is_num(v) and 0.3 <= v <= 3)), None)
                if bad:
                    err(f"{wp}.{bad}", f"{bad} must be in metres (0.3–3).")
                    break
                cover = get(w, "cover")
                if cover is not MISSING and not (isinstance(cover, str) and cover.startswith("cover.")):
                    err(f"{wp}.cover", "cover must be a cover entity, e.g. cover.….")
                    break
                contact = get(w, "contact")
                if contact is not MISSING and not (isinstance(contact, str) and "." in contact):
                    err(f"{wp}.contact", "contact must be an entity id, e.g. binary_sensor.….")
                    break
            check_info(get(ri, "info"), rp)
            check_ground(ri, rp)
            floor_level = get(ri, "floor_level")
            if floor_level is not MISSING:
                if get(ri, "kind") not in (MISSING, None, "room"):
                    err(f"{rp}.floor_level", "floor_level is for rooms inside the house (kind: room); a garden has ground.")
                elif not (is_num(floor_level) and -3 <= floor_level <= 2):
                    err(f"{rp}.floor_level", "floor_level must be metres above (+) or below (−) the level's floor (-3 to 2).")
            display_name = get(ri, "display_name")
            if display_name is not MISSING and not (isinstance(display_name, str) and display_name.strip()):
                err(f"{rp}.display_name", "display_name must be the text on the room's label.")
            for reading in ROOM_READINGS:
                sensor = get(ri, reading)
                if sensor is not MISSING and not (isinstance(sensor, str) and (sensor == "none" or sensor.startswith("sensor."))):
                    err(f"{rp}.{reading}", f"{reading} must be the sensor that measures this room, e.g. sensor.…, or none.")

        for i, oi in enumerate(items(get(li, "openings"))):
            op = f"{lp}.openings[{i}]"
            room = get(oi, "room")
            if room not in room_ids or isinstance(room, (dict, list)):
                err(op, f'Unknown room "{text(room)}" (rooms on this level: {join(room_ids)}).')
                continue
            side = get(oi, "side")
            if side not in SIDES:
                err(op, f'side must be one of {", ".join(SIDES)}, got "{text(side)}".')
                continue
            otype = nullish(get(oi, "type"), "window")
            if otype not in opening_types:
                err(op, f'type must be one of {", ".join(opening_types)}, got "{text(otype)}".')
                continue
            if not num(get(oi, "width")) > 0:
                err(op, "width must be positive.")
                continue
            lock = get(oi, "lock")
            if lock is not MISSING and not (isinstance(lock, str) and lock.startswith("lock.")):
                err(f"{op}.lock", "lock must be a lock entity, e.g. lock.….")
                continue
            blind = get(oi, "blind")
            if blind is not MISSING and not (isinstance(blind, str) and blind.startswith("cover.")):
                err(f"{op}.blind", "blind must be a cover entity, e.g. cover.….")
                continue
            blind_style = get(oi, "blind_style")
            if blind_style is not MISSING and blind_style not in BLIND_STYLES:
                err(f"{op}.blind_style", f'blind_style must be one of {", ".join(BLIND_STYLES)}, got "{text(blind_style)}".')
                continue
            tilt = get(oi, "tilt")
            if tilt is not MISSING and not (isinstance(tilt, str) and "." in tilt):
                err(f"{op}.tilt", "tilt must be an entity id, e.g. binary_sensor.….")
                continue
            cover_style = get(oi, "cover_style")
            if cover_style is not MISSING and cover_style not in COVER_STYLES:
                err(f"{op}.cover_style", f'cover_style must be one of {", ".join(COVER_STYLES)}, got "{text(cover_style)}".')
                continue
            if bad_look(oi, op, err):
                continue
            check_info(get(oi, "info"), op)

        for i, wi in enumerate(items(get(li, "walls"))):
            wp = f"{lp}.walls[{i}]"
            between = get(wi, "between")
            if truthy(between):
                pair = between if isinstance(between, list) else []
                unknown = [r for r in pair if r not in room_ids]
                if len(pair) != 2 or unknown:
                    err(wp, f"between needs two rooms of this level (unknown: {join(unknown) or 'none'}; rooms: {join(room_ids)}).")
                    continue
                wside = get(wi, "side")
                if truthy(wside) and wside not in SIDES:
                    err(wp, f'side must be one of {", ".join(SIDES)}, got "{text(wside)}".')
                    continue
                along = get(wi, "along")

                def point(q: Any) -> bool:
                    return isinstance(q, list) and len(q) == 2 and all(is_num(v) for v in q)

                if along is not MISSING and not (isinstance(along, list) and len(along) == 2 and all(point(q) for q in along)):
                    err(f"{wp}.along", "along must be the wall's two ends, [[x, y], [x, y]] in metres.")
                    continue
                thickness = get(wi, "thickness")
                if nullish(get(wi, "type"), "open") != "open" and thickness is not MISSING and not (0 < num(thickness) < 2):
                    err(wp, f"thickness is in metres, e.g. 0.12; got {text(thickness)}.")
                continue
            line = get(wi, "line")
            if truthy(line):
                a, b = get(line, 0), get(line, 1)
                pa = (coord(get(a, 0), "x", wp), coord(get(a, 1), "y", wp))
                pb = (coord(get(b, 0), "x", wp), coord(get(b, 1), "y", wp))
                if math.hypot(pb[0] - pa[0], pb[1] - pa[1]) < 0.05:
                    err(wp, "A wall line needs two different points.")
                    continue
                railing = get(wi, "railing")
                if get(wi, "type") == "railing" and railing is not MISSING and railing not in ("glass", "metal", "wood"):
                    err(f"{wp}.railing", f"railing must be glass, metal or wood, got {stringify(railing)}.")
                continue
            err(wp, "A wall entry needs between: [room, room] or line: [[x, y], [x, y]].")

        lout = get(li, "outline")
        if lout == "auto" or (auto_house and not truthy(lout)):
            if has_indoor:
                if auto_house and not house_outline:
                    house_outline = "auto"
            elif not house_outline:
                waiting.append(lp)
        else:
            outline = shape(lout, f"{lp}.outline") or house_outline
            if not outline:
                err(lp, "No outline: set outline on the house (shared by all levels) or on this level.")
        include = get(li, "include_floors")
        if include is not MISSING and not (isinstance(include, list) and all(isinstance(f, str) for f in include)):
            err(f"{lp}.include_floors", "include_floors must be a list of Home Assistant floor ids.")
        lelevation = get(li, "elevation")
        if lelevation is not MISSING and not (isinstance(lelevation, (int, float)) and not isinstance(lelevation, bool) and -20 <= lelevation <= 100):
            err(f"{lp}.elevation", f"elevation is the floor's height in metres (-20 to 100), got {stringify(lelevation)}.")
        lkind = nullish(get(li, "kind"), "floor")
        if lkind not in ("floor", "roof"):
            err(f"{lp}.kind", f"kind must be floor or roof, got {stringify(get(li, 'kind'))}.")
        if lkind == "roof" and index != len(levels_in) - 1:
            err(f"{lp}.kind", "A roof level must be the top level.")
        if lkind != "roof" and items(get(li, "roofs")):
            err(f"{lp}.roofs", "roofs belong on a roof level (kind: roof).")
        if lkind == "roof":
            for i, ri in enumerate(items(get(li, "roofs"))):
                rp = f"{lp}.roofs.{text(nullish(get(ri, 'id'), i))}"
                polygon = shape(ri, rp) if truthy(ri) and (truthy(get(ri, "rect")) or truthy(get(ri, "polygon"))) else None
                if not polygon:
                    err(rp, "A roof part needs rect: [x, y, width, depth] or polygon.")
                    continue
                rshape = get(ri, "shape")
                if rshape is not MISSING and rshape not in roof_shapes:
                    err(f"{rp}.shape", f"shape must be gable, hip, shed or flat, got {stringify(rshape)}.")
                    continue
                ridge_in = get(ri, "ridge")
                if ridge_in is not MISSING and ridge_in not in ("left_right", "up_down") and not is_num(ridge_in):
                    err(f"{rp}.ridge", f"ridge must be left_right, up_down or degrees, got {stringify(ridge_in)}.")
                    continue
                rpitch = get(ri, "pitch")
                if rpitch is not MISSING and not (is_num(rpitch) and 0 < rpitch < 75):
                    err(f"{rp}.pitch", f"pitch must be between 0 and 75 degrees, got {stringify(rpitch)}.")
                    continue
                roverhang = get(ri, "overhang")
                if roverhang is not MISSING and not (is_num(roverhang) and 0 <= roverhang <= 2):
                    err(f"{rp}.overhang", "overhang must be in metres (0–2).")
                    continue
                roffset = get(ri, "offset")
                if roffset is not MISSING and not (is_num(roffset) and -10 <= roffset <= 10):
                    err(f"{rp}.offset", "offset must be in metres (-10–10).")
                    continue
                rhigh = get(ri, "high")
                if rhigh is not MISSING and rhigh not in SIDES:
                    err(f"{rp}.high", f"high must be one of {', '.join(SIDES)}.")
                    continue
                rfinish = get(ri, "finish")
                if rfinish is not MISSING and not finish_ok(rfinish, catalog()["roof_finishes"]):
                    err(f"{rp}.finish", f"finish must be {ROOF_HINT}, got {stringify(rfinish)}.")
                    continue
                check_dormers(get(ri, "dormers"), f"{rp}.dormers")
                check_windows(get(ri, "windows"), f"{rp}.windows")
                check_furniture(get(ri, "furniture"), rp)
        levels.append({"id": lid, "index": index})

    # rooms that are parts of another
    for lid, rid, part_of in parts:
        path = f"levels.{lid}.rooms.{rid}.part_of"
        own = f"{lid}/{rid}"
        key = "" if not isinstance(part_of, str) else part_of if "/" in part_of else f"{lid}/{part_of}"
        if own not in whole:
            err(path, "A void can't be part of a room.")
        elif key == own:
            err(path, "A room can't be part of itself.")
        elif key not in whole:
            err(path, f"part_of must be the id of a room on this level, or level/room on another, got {stringify(part_of)}.")
        elif whole[key] is not MISSING:
            err(path, f'"{part_of}" is itself part of a room: name that one.')

    if not house_outline:
        for lp in waiting:
            warn(lp, "No rooms yet: draw rooms (outline: auto follows them) or set outline on the house or this level.")

    level_index = {lvl["id"]: lvl["index"] for lvl in levels if not isinstance(lvl["id"], (dict, list))}

    for i, fi in enumerate(items(get(h, "facade_openings"))):
        fp = f"facade_openings[{text(nullish(get(fi, 'id'), i))}]"
        side = get(fi, "side")
        if side not in SIDES:
            err(fp, f'side must be one of {", ".join(SIDES)}, got "{text(side)}".')
            continue
        if not num(get(fi, "width")) > 0:
            err(fp, "width must be positive.")
            continue
        if bad_look(fi, fp, err):
            continue
        otype = nullish(get(fi, "type"), "window")
        if otype not in opening_types:
            err(fp, f'type must be one of {", ".join(opening_types)}, got "{text(otype)}".')
            continue
        check_info(get(fi, "info"), fp)
        for level_id in items(get(fi, "levels")):
            if isinstance(level_id, (dict, list)) or level_id not in level_index:
                err(fp, f'Unknown level "{text(level_id)}" (levels: {join(lvl["id"] for lvl in levels)}).')

    for i, vi in enumerate(items(get(h, "vertical"))):
        vp = f"vertical.{text(nullish(get(vi, 'id'), i))}"
        polygon = shape(vi, vp)
        vfrom, vto = get(vi, "from"), get(vi, "to")
        frm = level_index.get(vfrom) if not isinstance(vfrom, (dict, list)) else None
        to = level_index.get(vto) if not isinstance(vto, (dict, list)) else None
        if frm is None:
            err(vp, f'Unknown level "{text(vfrom)}" in from.')
        if to is None:
            err(vp, f'Unknown level "{text(vto)}" in to.')
        if not truthy(get(vi, "rect")) and not truthy(get(vi, "polygon")):
            err(vp, "Stairs need rect: [x, y, width, depth] or polygon: [[x, y], …].")
        if not polygon or frm is None or to is None:
            continue
        if to < frm:
            err(vp, "to must be a level above from, or the same one (steps between two floor heights of it).")
            continue
        stair_shape = nullish(get(vi, "shape"), "straight")
        if stair_shape not in ("straight", "u_turn", "l_turn", "spiral", "curved"):
            err(vp, f'shape must be straight, u_turn, l_turn, spiral or curved, got "{text(stair_shape)}".')
            continue
        rail = get(vi, "railing")
        if rail is not MISSING and rail not in ("glass", "metal", "wood"):
            err(vp, f'railing must be glass, metal or wood, got "{text(rail)}".')
            continue
        turns = get(vi, "turns")
        if turns is not MISSING and (isinstance(turns, bool) or turns not in (0, 1, 2, 3)):
            err(f"{vp}.turns", f"turns is the number of quarter turns: 0 (straight), 1 (an L), 2 (a U) or 3; got {stringify(turns)}.")
            continue
        if truthy(turns) and stair_shape in ("spiral", "curved"):
            err(f"{vp}.turns", f"turns is for stairs in flights; a {stair_shape} stair turns by itself.")
            continue
        turn = get(vi, "turn")
        if turn is not MISSING and turn not in ("landing", "winders"):
            err(f"{vp}.turn", f"turn must be landing or winders, got {stringify(turn)}.")
            continue
        stringers = get(vi, "stringers")
        if stringers is not MISSING and stringers not in ("sides", "centre", "none"):
            err(f"{vp}.stringers", f"stringers must be sides, centre or none, got {stringify(stringers)}.")
            continue
        treads = get(vi, "treads")
        if treads is not MISSING and treads not in ("open", "solid"):
            err(f"{vp}.treads", f"treads must be open or solid, got {stringify(treads)}.")
            continue
        sfinish = get(vi, "finish")
        if sfinish is not MISSING and not finish_ok(sfinish, catalog()["floor_finishes"]):
            err(f"{vp}.finish", f"finish must be {FLOOR_HINT}, got {stringify(sfinish)}.")
            continue
        steps = get(vi, "steps")
        if steps is not MISSING and not (is_num(steps) and float(steps).is_integer() and 2 <= steps <= 40):
            err(f"{vp}.steps", f"steps must be a whole number (2–40), got {stringify(steps)}.")
            continue
        if to == frm and (stair_shape not in ("straight", "l_turn") or (turns is not MISSING and turns > 1)):
            err(vp, "Steps within a level go straight or turn once (turns: 0 or 1).")
            continue
        (minx, miny), (maxx, maxy) = bbox(polygon)
        up = nullish(get(vi, "up"), "east" if maxx - minx >= maxy - miny else "south")
        if up not in SIDES:
            err(vp, f'up must be one of {", ".join(SIDES)}, got "{text(up)}".')
            continue
        across = ["north", "south"] if up in ("east", "west") else ["east", "west"]
        start = nullish(get(vi, "start"), across[1])
        if start not in across:
            err(vp, f'start must be {" or ".join(across)} for a stair climbing {up}, got "{text(start)}".')
            continue
        length = maxx - minx if up in ("east", "west") else maxy - miny
        entry = nullish(get(vi, "entry"), 0)
        if not is_num(entry) or entry < 0 or entry > max(0, length - 0.5):
            err(vp, f"entry must be between 0 and {fixed(max(0, length - 0.5), 2)} m (the stairwell is {fixed(length, 2)} m long), got {text(entry)}.")
            continue

    roof = nullish(get(h, "roof"), {})
    ridge = get(roof, "ridge")
    if truthy(ridge) and ridge not in ("east_west", "north_south"):
        err("roof", f'ridge must be east_west or north_south, got "{text(ridge)}".')
    pitch = nullish(get(roof, "pitch"), 35)
    if not (num(pitch) > 0 and num(pitch) < 75):
        err("roof", f"pitch must be between 0 and 75 degrees, got {text(pitch)}.")
    check_dormers(get(roof, "dormers"), "roof.dormers")
    roof_shape = get(roof, "shape")
    if roof_shape is not MISSING and roof_shape not in ("gable", "hip", "shed", "flat"):
        err("roof.shape", f"shape must be gable, hip, shed or flat, got {stringify(roof_shape)}.")
    high = get(roof, "high")
    if high is not MISSING and high not in SIDES:
        err("roof.high", f"high must be one of {', '.join(SIDES)}.")
    roof_finish = get(roof, "finish")
    if roof_finish is not MISSING and not finish_ok(roof_finish, catalog()["roof_finishes"]):
        err("roof.finish", f"finish must be {ROOF_HINT}, got {stringify(roof_finish)}.")
    check_windows(get(roof, "windows"), "roof.windows")

    energy: list[dict[str, Any]] = []
    energy_in = items(get(h, "energy"))
    for index, e in enumerate(energy_in):
        ep = f"energy.{index}"
        kind = get(e, "kind")
        if not truthy(e) or kind not in ENERGY_KINDS:
            err(ep, f"kind must be one of {', '.join(ENERGY_KINDS)}, got {stringify(kind)}.")
            continue
        if kind != "solar":
            level = get(e, "level")
            known = level is not MISSING and not isinstance(level, (dict, list)) and level in level_index
            if not known:
                err(ep, f"A {kind} needs level: <level id> and at: [x, y]{f' (unknown level {chr(34)}{text(level)}{chr(34)})' if truthy(level) else ''}.")
                continue
            at = get(e, "at")
            if not isinstance(at, list) or len(at) != 2:
                err(ep, "at must be [x, y] in metres.")
                continue
        if kind == "device" and not truthy(get(e, "power")):
            err(ep, "A device needs power: <sensor>.")
            continue
        roof_side = get(e, "roof")
        if truthy(roof_side) and roof_side not in SIDES:
            err(ep, f"roof must be one of {', '.join(SIDES)}.")
            continue
        details = get(e, "details")
        if details is not MISSING and not (isinstance(details, list) and all(_detail_ok(d) for d in details)):
            err(f"{ep}.details", "details must be a list of entity ids, e.g. [sensor.heat_pump_cop].")
            continue
        energy.append({"index": index, "kind": kind, "name": get(e, "name")})
    taken: set[str] = set()
    for item in energy:
        given = get(energy_in[item["index"]], "id")
        if truthy(given) and given in taken:
            err(f"energy.{item['index']}", f'id "{text(given)}" is used twice.')
        base = slug(text(nullish(item["name"], item["kind"])))
        eid = nullish(given, base)
        n = 2
        while not truthy(given) and eid in taken:
            eid = f"{base}_{n}"
            n += 1
        item["id"] = eid
        taken.add(eid)
    for item in energy:
        to = get(energy_in[item["index"]], "to")
        if to is not MISSING:
            target = next((x for x in energy if x["id"] == to), None)
            if target is None or target is item:
                others = join(x["id"] for x in energy if x is not item)
                err(f"energy.{item['index']}", f'to must be the id of another energy item ({others}), got "{text(to)}".')

    if any(i["severity"] == "error" for i in issues):
        return issues
    inverted = get(h, "inverted_covers")
    if inverted is not MISSING and not (isinstance(inverted, list) and all(isinstance(c, str) for c in inverted)):
        err("inverted_covers", "inverted_covers must be a list of cover entities.")
    for index, r in enumerate(items(get(h, "robots"))):
        rp = f"robots.{index}"
        entity = get(r, "entity")
        kind = entity.split(".")[0] if isinstance(entity, str) else None
        if kind not in ("vacuum", "lawn_mower"):
            err(rp, f"entity must be a vacuum.* or lawn_mower.* entity, got {stringify(entity)}.")
            continue
        level = get(r, "level")
        if isinstance(level, (dict, list)) or level not in level_index:
            err(rp, f"level must be one of {join(level_index)}, got {stringify(level)}.")
            continue
        dock = get(r, "dock")
        if not isinstance(dock, list) or len(dock) != 2:
            err(rp, "dock must be [x, y] in metres.")
            continue
        rmap = get(r, "map")

        def pair(v: Any) -> bool:
            return isinstance(v, list) and len(v) == 2 and all(is_num(x) for x in v)

        if rmap is not MISSING and not (
            isinstance(get(rmap, "entity"), str)
            and get(rmap, "entity").startswith("image.")
            and pair(get(rmap, "size"))
            and pair(get(rmap, "origin"))
            and is_num(get(rmap, "scale"))
            and num(get(rmap, "scale")) > 0
            and (get(rmap, "rotation") is MISSING or is_num(get(rmap, "rotation")))
        ):
            err(f"{rp}.map", "map needs entity (image.*), size [width, height] in pixels, origin [x, y] in metres, scale (metres a pixel) and optionally rotation.")
            continue
    for index, sec in enumerate(items(get(h, "sections"))):
        sp = f"sections.{index}"
        line = get(sec, "line")

        def point(p: Any) -> bool:
            return isinstance(p, list) and len(p) == 2 and all(is_num(x) for x in p)

        if not isinstance(get(sec, "id"), str) or not isinstance(line, list) or len(line) < 2 or not all(point(p) for p in line):
            err(sp, "A section needs id, line: [[x, y], [x, y], …] and look: north, east, south or west.")
            continue
        look = get(sec, "look")
        if isinstance(look, (dict, list)) or look not in SIDES:
            err(f"{sp}.look", f"look must be one of {', '.join(SIDES)}, got {stringify(look)}.")
            continue
        axis = 1 if look in ("east", "west") else 0
        across = [p[axis] for p in line]
        if abs(across[-1] - across[0]) < 0.5:
            err(f"{sp}.line", "line must run across the way one looks (at least 0.5 m), e.g. from west to east for look: north.")
            continue
        # a stepped line keeps going one way across: each stretch keeps the strip across from it
        way = 1 if across[-1] > across[0] else -1
        back = next((i for i in range(1, len(across)) if (across[i] - across[i - 1]) * way < -1e-6), 0)
        if back:
            err(f"{sp}.line.{back}", "line must keep going one way across the view; a step goes straight back or forth, not back across.")
            continue
        depth = get(sec, "depth")
        if depth is not MISSING and not (is_num(depth) and depth > 0):
            err(f"{sp}.depth", f"depth must be metres (more than 0), got {stringify(depth)}.")
    north = get(h, "north")
    if north is not MISSING and not is_num(north):
        err("north", f"north must be degrees (a number), got {stringify(north)}.")
    for key, domain in (("weather", "weather"), ("snow_depth", "sensor")):
        entity = get(h, key)
        if entity is not MISSING and not (isinstance(entity, str) and entity.startswith(f"{domain}.")):
            err(key, f"{key} must be a {domain}.* entity, got {stringify(entity)}.")
    house_name = get(h, "display_name")
    if house_name is not MISSING and not (isinstance(house_name, str) and house_name.strip()):
        err("display_name", 'display_name must be the text on the button for the whole house, e.g. "All".')
    return issues


def errors(house: Any) -> list[dict[str, str]]:
    return [i for i in validate(house) if i["severity"] == "error"]


def describe(issues: list[dict[str, str]]) -> str:
    """Issues as lines for people and assistants: `path: message`."""
    return "\n".join(f"{i['severity']}: {i['path'] or '(house)'}: {i['message']}" for i in issues)
