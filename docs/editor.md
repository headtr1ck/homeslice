# The Homeslice editor

The editor is an admin sidebar page in Home Assistant (*Homeslice*). There is no drawing
program to learn and nothing to export from another tool: no SVG to draw elsewhere, no 3D
model from Blender. You draw the house over your floor plan, with snapping walls, a wall
view for exact placing, and a live 3D preview.

![The editor: the plan of the ground floor, the 3D preview and the living room's finishes](images/editor.jpg)

- [Start a house](#start-a-house)
- [Getting around the editor](#getting-around-the-editor)
- [1. Rooms & walls](#1-rooms--walls)
- [2. Doors & windows](#2-doors--windows)
- [3. Objects & entities](#3-objects--entities)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Furniture library](#furniture-library)
- [Backup, YAML and restore](#backup-yaml-and-restore)
- [Imports](#imports)

## Start a house

Open **Homeslice** in the sidebar and create a house: pick its floors, give rough outside
dimensions, and each floor starts with a placeholder room per area. Levels are your Home
Assistant floors, rooms are your HA areas, and their lights, blinds, sensors and devices
are found by themselves. Rename an area in HA and the house follows; nothing to keep in
sync by hand.

What the editor covers: rooms traced over a floor plan image (straightened and scaled with
a ruler), walls and corners dragged with snapping, doors and windows with their blinds,
stairs, furniture, lights, cameras, energy devices, [robots](robots.md), roof levels,
curved walls; your own pieces from simple shapes (`pieces:`); duplicate floors, move rooms
and pieces between floors, pieces only there while a helper is on; undo/redo; the whole
house as YAML in and out; backup and restore.

Save with `Ctrl+S`. Cards update at once. Can't find something? `Ctrl+K` (or the magnifier in
the header) searches every tool, setting, floor and room.
New to it? The first time, the editor offers a short guided tour: six things to do (pick a
floor, draw a room, reshape it, a door or window, furniture, save), each ticked off when done.
`?` restarts it.

## Getting around the editor

The main gestures, each in a few seconds (on the demo house).

Draw a room with the room tool (`R`); double-click a wall for a new corner and drag it out.

![Drawing a room in the garden, then a corner added on its wall and dragged out](../assets/clips/room.webp)

Doors & windows (`D`): pick one in the library, then click a wall.

![A window put on the kitchen wall and a door on the garage wall from the doors & windows library](../assets/clips/openings.webp)

Furniture (`F`): search the library, drag a piece onto a room; `R` turns it.

![A sun lounger found in the library, dragged into the garden and turned](../assets/clips/furniture.webp)

**+ Level** adds a floor (it can start from the one below); the stairs tool (`S`) draws the stairs up to it.

![A new floor added on top and started from the first floor, then stairs drawn up to it](../assets/clips/floors.webp)

A balcony: the balcony tool (`B`) on an upper floor, outside the house (it gets a railing); **+ Roof** adds the roof.

![A balcony drawn outside the first floor, then the roof level added with a ready-made roof](../assets/clips/balcony.webp)

Link a lamp to its light in the inspector; on the card it lights up with it.

![The floor lamp linked to the reading lamp in the editor; on the card a tap turns it on](../assets/clips/lamp.webp)

**Devices** (in a room's panel) lists what Home Assistant has in the room's area that isn't on the plan
yet. Drag one to its place: as the piece it is where that is clear (a smart plug, a motion sensor…), or as
a *hidden point* for what nobody sees, such as a relay behind a switch. Hidden points aren't drawn in the
house; the card's [signal map](card.md#signal-map) shows the device there.

## 1. Rooms & walls

Drag rooms into shape, or upload the floor plan (level inspector), set its scale with two
points of a known length, and draw rooms over it (`R`). A floor can have a few images under
it (the floor plan, a robot vacuum's map, true to scale): switch between them with `N`.
Outside walls of the floors below and above show dashed; dragging snaps to them, and an
outside wall in line with the floor below or above moves on both (Shift: this floor only). Walls appear by themselves; a wall
between two rooms can be dragged on its own or switched to *open* (e.g. an open kitchen).
Stairs: `S`. A short one drawn against the edge of a room with a higher floor, or under a door to it, becomes
steps up to that room (set a room's *Floor height* first); from the garden, steps up to a door.

The rooms button holds more:

| Tool | Key | What it does |
| --- | --- | --- |
| Room | `R` | Draw a room |
| Wall | `W` | A free-standing wall |
| Railing | `G` | Galleries and stair edges |
| Balcony | `B` | A balcony or terrace |
| Divider | `X` | A line across a room makes two rooms with no wall between (e.g. kitchen and dining area) |
| Assign | `A` | Drag a Home Assistant area onto a room, or into a shape your walls close off, which becomes a room; it lights up before you let go |

Walls that close a shape make it a room at once (cut out of the room they stand in, or a
hole in it when wholly inside, like a closet). Rooms without an area say **Unassigned room!**,
with a button that opens the assign tool; one that belongs to another room is merged into it.

**One room in parts.** A garden in two pieces, or the hall, stairs and landing: select the smaller part, *Merge into…*, and
click the main room, on this floor or another one. The main room gives the name, and its area to parts without one
(*Make this the main part* changes which it is). Cards then show one room, with one name, one button and one popup for everything
in it; parts standing apart on a floor (a front and a back yard) each say the name, tiny ones (under 4 m²) aside. Each part keeps its shape, floor and furniture, and its own Home Assistant area if you give it one. The wall between
two parts goes, unless there is a door or window in it. *Make it a room of its own* takes a part out again.

A room drawn over others takes its space from them (the walls along its sides are the ones
already there, cut at its corners), and a wall drawn along an existing one adds only what is
new, so tracing a plan room by room over the starting rooms just works.

**Roofs.** The roof is a level of its own: **+ Roof** under the floors, then presets, more
parts and solar panels. Roof parts can have any angle, roofs can start a floor lower (walls
cut along them), with coverings, dormers, roof terraces (an outdoor room under the slope,
the roof cut away above it), roof windows with shutters and solar panels on the slope.

**Terrain.** A garden's ground can rise and fall: select it and tick *Terrain*. Each corner gets
its height on the plan: drag it up or down (5 cm steps, Alt freely) or type it in the list. Two
corners lowered make an even slope. *Add a point* for a hill or a hollow and drag it where it
belongs; give it a *Reach* to keep its mound local. Contour lines show the ground every 25 cm,
and everything in the garden stands on it; the house shows its plinth where the ground falls away.
Paths, beds, gravel, streams and snow lie along the slope; ponds, pools and a terrace or deck of
its own shape stay level, the ground flattened under them as if dug in or built up.

**Finishes.** Select a room to give its floor and walls a finish (wood, tiles, stone,
paint, acoustic panels, brick…), one wall a different one, and the outline for the facade.
Besides the built-in finishes, the picker offers Poly Haven's photo textures (CC0), which
Home Assistant downloads once when you pick one, and pictures of your own.

**Your own textures.** Furniture takes them as well: the dashed **+** beside a piece's finishes (and
its second colour) opens Poly Haven's textures and *Your pictures*, wherever a texture would show on
the piece. Take the photo from straight ahead, upload it, and enter how wide the picture is in
reality; a rug's is as wide as the rug, so a photo of the whole rug shows once. If a picture's
edges don't meet, it is mirrored from copy to copy, so no seam shows. Pictures are scaled down to 1024 pixels, kept
without their metadata (no GPS position) and shown only to who is logged in to Home Assistant.

## 2. Doors & windows

Click a wall to add a window, link its blind and contact. Doors, windows and stairs share
one toolbar button (`D`, `S`).

## 3. Objects & entities

Lights are placed automatically and can be dragged. Drag furniture from the
[library](#furniture-library) (wall pieces go against a wall; `R` to turn), or select a room
and click a piece: it goes to a free spot of the room, off the other pieces and the room's
name (a fridge, a bed or a sofa with its back to a wall). Place solar,
battery, grid and power-measured devices for the energy overlay (`E`), and robot vacuums
and mowers (`O`, see [robots](robots.md)).

Hedges, fences and paths can follow a line: select one and click *Along a line*, then drag its
points on the plan, *Add a corner* where it turns and tick *Rounded* for curves (*Straight
again* undoes it). A path along a line plants a hedge beside it (*Hedge on the left / right*)
and runs an LED strip along its edge (*LED strip along it*, choosing the light). An LED strip
light can follow a line of its own the same way (its *Along a line* in the light's shape).
A stream (*Water* in the library) follows a line the same way: a brook, a rocky stream, a canal
or a dry creek bed.

Ponds, pools, flower beds and paths can take a shape of their own: select one and click *Draw
its own shape*, then drag its corners, *Add a corner* for more and tick *Rounded* for a kidney
pond or a curved terrace (*Rectangle again* undoes it). A pond's edge can be stones, a stone
coping or reeds; a path of its own shape is a terrace, a deck, crazy paving or gravel.

## Keyboard shortcuts

Press `?` in the editor for this overview.

| Key | Action |
| --- | --- |
| `V` | Select and drag |
| `R` | Draw a room (objects mode: turn the selected furniture, Shift: the other way) |
| `S` | Draw stairs |
| `W` | Draw a free-standing wall |
| `G`, `B`, `X`, `A` | Railing, balcony, divider, assign |
| `M` | Measure |
| `C` | Section: drag a line across the house; the card gets a button that shows the house cut there. Selected: drag its points, add steps, give it a depth; the rooms it shows are tinted, and the checklist names rooms no section shows |
| `D` | Doors & windows |
| `F` | Furniture |
| `E`, `O` | Energy, robots |
| `Ctrl+D` | Duplicate the selected furniture |
| `Del` | Delete what is selected |
| `N` | The next image under the floor |
| `Ctrl+K` | Search: any tool, setting, floor or room by name ("balcony", "fence", "roof", "kitchen") |
| `Esc` | Cancel, deselect |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Ctrl+S` | Save |
| `Alt` | Hold while dragging: no snapping |
| `Shift` | Hold while dragging an outside wall or corner: this floor only |
| `← ↑ → ↓` | Nudge stairs or energy items (Shift: 50 cm) |
| Double-click | On a wall: add a corner; on a corner: remove it |
| Wheel / drag the background | Zoom / pan the plan |
| `?` | The shortcut overview |

## Furniture library

600 pieces, many in several looks (marked with a small icon), drawn to their size, with nothing to download. Sofas get more seats as they
get wider, kitchens more units, wardrobes more doors — in your finishes, and they react:
screens show what plays, fans turn, radiators glow, cars come and go.

The library has four sources:

- **Built-in:** pieces drawn by Homeslice to their size, with a finish and often a second
  colour: sofas, wardrobes, kitchens, bathroom, lamps, plants, garden, play, cars and
  bikes… Every built-in piece is drawn in code by Homeslice (MIT); a card loads that code
  only when its house shows detailed furniture.
- **Poly Haven:** realistic models, downloaded into Home Assistant once when placed.
- **Sketchfab:** with your own account (see below).
- **Custom:** upload your own `.glb`. It has to be self-contained: models that load
  textures or data from other websites are refused, so no screen showing your house
  contacts a stranger.

### Poly Haven

The Poly Haven library uses the [Poly Haven](https://polyhaven.com) API; its models are
CC0. Home Assistant downloads a model (1k textures) into `<config>/.cache/homeslice/` the
first time a house uses it, and every device loads it from there. Home Assistant's backups
leave that folder out: the models come back by themselves after a restore. Homeslice is not made or
endorsed by Poly Haven.

### Sketchfab

Sketchfab works with your own account: paste your API token
([sketchfab.com/settings/password](https://sketchfab.com/settings/password)) into the
editor's Sketchfab tab. Home Assistant keeps it (like any integration's credentials, in its
`.storage` folder, in its own encrypted backups, never in Homeslice's export) and sends it
only to Sketchfab's API; browsers never see it. Search finds what your account may
download: free models of any licence (a home is personal use, so non-commercial ones are
fine too) and the ones you bought. A model is downloaded once into Home Assistant, checked
like an upload, and keeps its author and licence, shown with the piece. Exports are never
held back, but a backup or 3D export says which models in it are for your own use only
(bought ones) and which need their author's credit when shared. Homeslice is not made or
endorsed by Sketchfab.

### Clean-up of downloads

Downloads clean up after themselves: Poly Haven models and textures and Sketchfab models
that no house has used for a week are removed (Poly Haven ones come back by themselves if
used again). Your own uploads stay until you delete them in the library.

Sketchfab models and uploads are kept light, so a wall tablet can draw a whole furnished
house and Home Assistant's backups stay small. The pictures inside them are scaled down to
1024 px (a 4K texture on a chair is never seen on a floor plan). Before a model is kept,
the editor asks **how much detail** it keeps: the model as it came beside it as it would be
kept, turned together by dragging, with the triangles and size of each and *Show the
triangles* to see the mesh. Pick all of it, 50,000, 20,000, 10,000 (suggested: on the plan
a piece is a few dozen pixels wide, where that looks like the original) or 5,000 triangles.
A heavy model is simplified by merging nearby points (texture seams kept); small parts keep
relatively more, so a pot's foot doesn't go jagged under a plant's leaves. *Cancel* keeps
nothing. To change a model's detail later, add it again. Models kept before this were made
light once (to about 50,000 triangles) and stay as they are.

## Backup, YAML and restore

- Editor → ⚙ → *Download* saves the house as YAML. A house saved by one version opens in
  every later one, but a copy of your own is always a good idea.
- Paste a house in the editor's *House settings* (*Replace the house with this YAML*); the
  [house format](yaml.md) describes it.
- Every save keeps the previous version: editor → ⚙ → *Restore the version from …*.
- Editor → ⚙ → *Versions*: keep the house as it is now under a name ("Before the renovation",
  up to 30 per house, in backups too). *Compare* lays that version's rooms dashed over the plan
  and lists what changed since (rooms grown, added or taken away, doors and windows, furniture);
  *Restore* brings it back into the editor (Ctrl+Z takes it back, *Save* keeps it).
- Editor → ⚙ → *Download a backup*: everything Homeslice keeps in one zip (all houses, plan
  images, uploaded models and the house book's photos); *Restore a backup* brings it back,
  on this Home Assistant or another, checking every file. Home Assistant's own backups
  include all of it too; this one moves a home, or keeps a copy elsewhere.
- The same for scripts (a long-lived token of an admin), e.g. a copy every night:
  ```sh
  curl -H "Authorization: Bearer $TOKEN" -o homeslice-$(date +%F).zip http://homeassistant:8123/api/homeslice/backup
  curl -X POST --data-binary @homeslice-2026-12-07.zip -H "Authorization: Bearer $TOKEN" http://homeassistant:8123/api/homeslice/backup   # restore
  ```
- A 3D export of the house (*Download .glb*), and one for a 3D printer (*For a 3D printer (STL,
  1:100)*): walls, floors, the roof and stairs in millimetres at 1:100, standing on the bed, without
  furniture, glass or the garden.
- Editor → ⚙ → *House book*: a printable book of what the [house book](yaml.md#the-house-book)
  knows. Per floor, the card's 2D plan with every entry numbered where it is; then each
  entry with what you tick: notes (with when they apply), photos, facts, tasks, links, and
  private entries only if asked for. It opens in a page of its own with a *Print* button;
  the browser's print dialog saves it as PDF. For a house-sitter, a buyer or the drawer.

## Imports

Editor → ⚙ → *Import*:

- **From Sweet Home 3D (.sh3d):** rooms, doors, windows and furniture come in as YAML to
  check before using it.
- **Plan from another 3D floor-plan card (.json):** its plan export or backup (or its
  `.storage` file, or its simple hand-written plan format) comes in with floors, rooms and
  their areas, open-plan walls, doors and windows with their blinds, contacts and locks,
  furniture, lamps, cameras and stairs; what has no place yet is listed.
- **Floor plan drawing (.svg)**, e.g. from an SVG floor-plan card: closed shapes become
  rooms (named by their label or id), and elements whose id or class names an entity
  (`light.kitchen`) become that light or device in the room under them. You say how wide
  the drawing is in reality.
- **iPhone room scan (.usdz)**, a room scanned with an iPhone or iPad with a LiDAR sensor
  (Apple RoomPlan; its JSON export is read too): the room (or the rooms of a multi-room scan,
  named as scanned), its doors, windows and openings in their walls, and the furniture it
  recognised (beds, sofas, tables, storage, kitchen appliances, bathroom fittings…) where it
  stood. The scan is turned so its walls run square to the plan; set where north is afterwards.
- **CAD drawing (.dxf)**, an architect's plan saved as DXF (a DWG must be saved as DXF
  first): closed polylines become rooms, or, where the walls are drawn as loose lines, the areas
  they close off; a text inside a room names it. Rooms drawn on their walls' inner faces grow
  to the walls' centres. The drawing's units give the scale (guessed from its size if it names
  none: check the sizes then).

To let an AI assistant draw the house instead, see [AI assistants](llm.md).
