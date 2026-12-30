# Writing a Homeslice house (guide for AI assistants)

Homeslice draws a Home Assistant home as a 3D house: levels are Home Assistant floors,
rooms are areas, windows carry their blinds and contact sensors, lights glow where they
are. A house is one YAML (or JSON) document in the format below. Write it, check it with
the validate tool, fix every error it reports, then save it. Home Assistant keeps the
previous version, so a save can be undone in the editor (⚙ → Restore previous version).

## Workflow

1. Read this guide and the **Home Assistant context** after it: the floors, areas and
   entities you can link, with their real ids. Never invent ids.
2. If a house exists, start from it (get-house tool) and change only what was asked.
3. Plan the levels (one per Home Assistant floor, bottom to top) and the outline, then
   one room per area. Use the user's floor plan or description for sizes; ask about
   missing dimensions rather than guessing wildly. Round to 5 cm.
4. Add doors and windows with their covers (`cover.*`) and contacts (`binary_sensor.*`).
5. Validate, fix every error (the messages say how), validate again, then save.
6. Tell the user what you assumed (sizes, which window is which) so they can correct it
   in the editor (sidebar → Homeslice), where walls and pieces can be dragged into place.

## Coordinates

- Metres. `x` points **east**, `y` points **south** (north is up, as on a printed plan),
  heights go up. These are the plan's directions: north is the plan's top, east its right,
  whichever way the house really faces (`north:` gives the real direction, for the sun). The origin is the outline's north-west corner, usually `[0, 0]`.
- `rect: [x, y, width, depth]` is the north-west corner plus size; `polygon:
  [[x, y], …]` for L-shapes (any order of points, at least 3).
- Rooms are measured on **wall centre lines**: neighbouring rooms share an edge exactly
  (no gaps for walls). Walls are generated from the rooms; you never draw them.
- A room lying wholly inside another (a walk-in wardrobe, a shaft, a closet in the middle of
  a room) is a **hole** in it: it gets its own walls and floor, the outer room keeps its
  shape. Two rooms may share one `area_id` (an alcove behind an opening that Home Assistant
  counts as part of the living room); the area's lights then go to the larger one.
- `outline` is the **centre line of the outside walls**, like every other line: outside
  walls are centred on it (half their thickness sticks out). Rooms along the outside go
  right up to the outline. Measured from outside, the house is half a wall bigger on each side.
- `outline: auto` instead: each level's outline is the outer edge of its rooms (gardens and
  balconies left out, so an overhang comes out right), the house's (façade, roof) the
  lowest level's. Good when the rooms are the house; set a shape when the outside differs.
- A building standing on its own (a garden shed, a detached garage, a garden house): its
  rooms (kind `room`, with their `area_id`) drawn apart from the house, wholly outside the
  outline. It gets outside walls, a floor slab and a low roof of its own. One of its rooms
  may set the building's roof and walls: `building: {roof: shed|gable|hip|flat, pitch: 25,
  roof_finish: roof_metal, thickness: 0.12, facade: wood_cladding}`; `open: true` is a
  carport (a roof on posts, no walls). A room of the house with `building` gets a warning. A
building of its own can have upper floors (a garage with a loft): rooms on the next level over
the same footprint; its stairs are `vertical` like the house's; its settings (on a room of any
of its floors) count for all of them; the roof sits on its top floor.
- Positions inside a room (lights, furniture) are metres east and south of the room's
  north-west corner (of its bounding box), not plan coordinates.

## Structure

```yaml
schema: 2                     # always 2
id: home                      # slug: a-z, 0-9, _
name: Home
outline: { rect: [0, 0, 10, 8] }
party_walls: [east]           # outside walls shared with a neighbour (terraced houses)
roof: { ridge: east_west, pitch: 35 }      # optional; ridge east_west or north_south
# dormers: [{side: south, at: 4, width: 1.6, shape: gable}]  (side: a slope's side; at: metres along the ridge; shape gable or shed)
# shape: gable | hip | shed (high: <side>) | flat; finish: roof_clay | roof_concrete | roof_slate | roof_shingles | roof_metal | roof_green
# windows: [{side: south, at: 2, up: 1.5, width: 0.78, height: 1.18, cover: cover.…, contact: binary_sensor.…}]  (up: metres up the slope)
# Or the roof as the top level (`kind: roof`, no floor_id, no rooms) with `roofs:` parts, each
# {id, rect or polygon, shape, ridge: left_right | up_down | degrees, pitch, overhang, offset (metres;
# negative: the roof starts lower and the walls below are cut along it), high, finish, dormers,
# windows, furniture (pieces on the slope: modern:solar_panel, modern:satellite_dish)}.
north: 0                      # optional: degrees the plan's north is turned east of true north
levels:                       # bottom to top
  - id: ground
    floor_id: ground_floor    # the Home Assistant floor (see the context)
    height: 2.6               # optional, storey height in metres (default 2.6)
    elevation: -1.3           # optional, a split level: its floor exactly here (others stack without it)
    # outline: {rect: …}      # only if this level differs from the house outline
    # include_floors: [outside]  # more HA floors whose areas are on this level
    rooms:
      - id: living
        area_id: living_room  # the Home Assistant area
        rect: [0, 0, 6, 8]
        floor: wood           # wood, tile, carpet, concrete, paving, gravel, lawn
      - { id: kitchen, area_id: kitchen, rect: [6, 0, 4, 4], floor: tile }
      - { id: hall, area_id: hall, rect: [6, 4, 4, 4], floor: tile }
      - { id: garden, area_id: garden, kind: outdoor, rect: [0, 8, 10, 6] }   # outside the outline
    walls:
      - { between: [living, kitchen] }     # no wall there: open plan
    openings:
      - { room: living, side: south, at: 1, width: 2.4, cover: cover.living_room_blind }
      - { room: hall, side: north, at: 1.5, width: 1, type: door, style: entrance_panes }
      - { room: living, side: east, at: 5, width: 0.9, type: door }   # an inner door, to the hall
vertical:
  - { id: stairs, rect: [8, 5, 2, 3], from: ground, to: first }
```

### Rooms

- `kind`: `room` (default), `outdoor` (garden, terrace, balcony: no walls, lawn floor) or
  `void` (an empty gap, e.g. the air space of a gallery).
- Every area of a floor should get a room; the editor's checklist lists missing ones.
- `lights` are optional: the area's lights are placed automatically. List one only to
  place it (`at`), hide it (`hidden: true`) or add a light from another area. `type`
  says how it looks: `lamp` (default), `spot` (ceiling downlights; `spots: [[x, y], …]`
  adds more downlights on the same light), `strip` (an LED strip from `at` to `to`, or along
  `line: [[x, y], …]` with `smooth: true` for rounded corners; optional `height` in metres) or
  `indirect` (light washing the room's walls).
  `with: [light.b, light.c]` makes a lamp group: its button switches and dims those too (their
  own buttons go). Several pieces linked to one light (an HA light group) share one button.
- `awning: cover.…` on an outdoor room: an awning on the house wall over it.
- `railing: glass` (or `metal`, `wood`) on an outdoor room: a balcony or roof terrace, a solid floor with a railing on its free edges.
- `ground` on a garden (an outdoor room outside the house): its terrain. `corners`: the ground's
  height in metres above (+) or below (−) the house's ground at each corner, in the room's corner
  order (a rect's north-west, north-east, south-east, south-west); `points: [{at, height, reach}]`
  inside it (`at` from its north-west corner). The ground passes through them all, straight
  along the edges, smooth between; `reach` keeps a point's mound or hollow local. Two corners
  lowered make an even slope: `ground: {corners: [0, 0, -1.5, -1.5]}`. Its pieces stand on it;
  paths, beds, gravel and streams lie along the slope; ponds, pools and paved terraces or decks
  of their own shape (`area`) are level, the ground flat under them and blending back round them.
- `roof_windows: [{at: [x, y], width, height, cover: cover.…, contact: binary_sensor.…}]` on a
  room of the floor under the roof: windows in the slope above that spot (`at` like lights). The
  roof's own `windows:` (by slope side) still work; a room's are easier to link to its area.
- A roof terrace is an outdoor room inside the outline on the top floor (or the floor under a
  roof level), reaching the eave: no outside wall along it, the railing on its open edges, decking,
  and the roof above it cut away. Give the room next to it a door onto it.
- `floor_level: -0.4` on a room: its own floor height in metres above (+) or below (−) the
  level's floor (-3 to 2): a sunken living room, a garage a few steps down, a raised study. What
  stands in it, its doors and windows go with it (their heights count from its floor); a door
  between two heights starts at the higher one; the ceiling stays. A whole storey half a level
  up or down is a level with its own `elevation`.
- `part_of: garden` on a room: it is a part of that room (its id, or `level/room` on another floor), e.g. a garden in
  two pieces or a staircase over several floors. On cards they are one room: one name, one button, one popup. Each part
  keeps its shape, finishes and pieces; it takes that room's name and, without an `area_id` of its own, its area. Name the
  main room, never another part. A room that is only L-shaped is one `polygon`, not parts.
- `display_name: Bathroom` on a room: a shorter name on its label on cards; panels and lists keep the area's.
  On a level (`display_name: G`): a shorter name on its floor button; the tooltip keeps the full one.
  On the house itself (`display_name: All`): the same for the button that shows every floor.
  Each can be an icon instead (`display_name: mdi:shower`, `mdi:home-floor-g`, `mdi:home`).
- `weather: weather.home` and `snow_depth: sensor.…` on the house: what cards can show of the weather and lay
  on the roofs as snow; each card switches them on (`weather: true`, `snow_depth: true`).
- `temperature: sensor.…` on a room (also `humidity`, `carbon_dioxide`, `pm25`, `volatile_organic_compounds`,
  `illuminance`): the sensor that measures it. Leave it out for the area's own; `none` when the area's only such
  sensor is an appliance's (a washing machine). Whether a card shows a reading is the card's option, not the house's.
- `underfloor: climate.…` on a room: underfloor heating, its loops glow in the floor while it heats, on cards with `heating: true` (also a valve, switch or binary sensor).
- `cameras: [{entity: camera.…, at: [x, y], direction: 180, fov: 90, range: 5, height: 2.3,
  motion: binary_sensor.…}]`: a camera where it hangs and what it sees; `direction` is
  degrees clockwise from the plan's top (0 up, 90 right). The view turns red while
  `motion` is on; a tap shows the camera.
- `devices: [{entity: switch.…, at: [x, y]}]`: devices nobody sees (a relay behind a switch, a plug
  behind the sofa), any entity of them; not drawn, the signal map shows them there. One to see is a
  piece of furniture (`modern:smart_plug`…) with its `entity`.
- Finishes: `floor` (wood, pine, oak_dark, oak_herringbone, bamboo, tile_white, terrazzo, concrete, carpet…;
  outdoor: lawn, paving, gravel, decking), `wall` for the room's inside walls (paint_white,
  paint_sage, acoustic_oak, pine_boards, stone_wall, brick_red, tile_subway…) and `wall_sides: {north: acoustic_oak}`
  for one side in another finish. `facade` on the house is the outside of the exterior
  walls (render_white, brick_red, wood_cladding…). All finishes are in the catalogue; a
  Poly Haven texture is `polyhaven:<texture id>`, a picture uploaded in the editor
  `photo:<file>@<metres it is wide>`. A `modern:` piece's `finish` and `accent` take both, too.

### Openings (doors and windows)

- `room` and `side` (north, south, east, west) pick the wall; `at` is metres from the
  room's **west** end (north and south walls) or **north** end (east and west walls);
  `width` in metres. An inner door is listed once, on either room.
- `type`: `window` (default), `door`, `garage_door`, `opening` (a gap without a door).
- `sill` and `height` default by type (windows 0.9 and 1.3, doors 0 and 2.1).
- `style` (see the catalogue in the context): windows `single`, `double`, `triple`,
  `fixed`, `split` (double window over a fixed pane), `split_single`, `triangle` (a fixed pane
  under a gable; `tip: 0…1` puts its tip from the left end to the right, seen from the room,
  default 0.5), `hung` (a sash that slides up), `slider`, `round`; doors `single`,
  `double`, `sliding`, `sliding_glass`, `sliding_triple`, `glass`, `glass_double`, `entrance_strip`,
  `entrance_panes`, `entrance_sidelight`, `sidelights`, `dutch`, `barn`, `folding`, `pivot`; openings
  `square`, `arch`, `round` (a moon gate). Default: double when wider than 1.3 m (windows) or 1.4 m
  (doors), else single.
- `design` (see the catalogue): what the bars or the leaf look like, e.g. a window's `grid`, `cross`,
  `slim`, `shoji`, a door's `flush`, `bar`, `slats`, `panels_6`, `half_glass`, `boards`, a garage door's
  `raised`, `carriage`, `glass`. `color`: what it is painted in (`white`, `black`, `oak`, `green` …; default:
  the design's own). `head`: `arch`, `fanlight` (doors) or `transom` on top, within the opening's height.
  `shutters`: a colour, for louvred shutters folded open beside a window (for show; a motorised one is `cover`).
- `hinge: left|right` (seen from the room; a sliding door's leaf is on that side while closed), `swing: in|out`.
- `cover: cover.…` (blind, shutter, garage door: drawn as far open as it reports) and
  `contact: binary_sensor.…` (window or door sensor: the door swings open, the window tilts;
  a garage door with only a contact opens with it). `cover_style: venetian`: the outside
  cover is an external venetian blind (raffstore) whose slats turn with its tilt.
- `tilt: binary_sensor.…` on a window: on while tilted, so a tilted window shows tilted in at
  the top and an open one swung open (and is "tilted", not "open", in notes). A `contact` may
  also be a sensor saying `open`, `tilted` or `closed`, or a motorised window's cover (device
  class window): it opens as far as reported, a tap opens or closes it, a long press offers
  its position and tilt. Façade openings take `tilts: {level: binary_sensor.…}` and `cover_style`.
- `blind: cover.…`: an inside blind besides the outside `cover` (shutter); `blind_style: roller`
  (default) or `venetian` (slats that turn with the cover's tilt). Façade openings take
  `blinds: {level: cover.…}`.
- `lock: lock.…` on a door: a smart lock, shown on the door (a tap locks or unlocks; jammed
  is marked; a long press offers *Open door* on locks that can unlatch it). Façade openings
  take `locks: {level: lock.…}`. A piece linked to a lock locks and unlocks the same way.
- Windows stacked on several floors at the same place can be written once as
  `facade_openings` on the house: `{side, at, width, levels: [ground, first], covers:
  {ground: cover.a, first: cover.b}}` with `at` from the outline's west or north end.

### Curved walls

Any shape (a room, the outline) can bow some of its edges: `curves: [{edge: 2, bulge: 1.5}]`.
Edges count from the first corner; a rect's are 0 north, 1 east, 2 south, 3 west. `bulge` is how
far the middle of the edge stands out, in metres (negative: in), at most half the edge. A room
on a curved outside wall needs the same curve (and a room outside it, like a garden, the opposite
bulge on its edge). Doors and windows on a curved side follow the arc in parts.

### Walls

Generated from the rooms. Entries under a level's `walls` only change them:
`{between: [a, b]}` removes the wall between two rooms (open plan; `side: north` limits
it to one side of the first room, `along: [[x, y], [x, y]]` to the one wall on that line); `{between: [a, b], type: wall, thickness: 0.2}` gives
that wall its own thickness; `{line: [[x, y], [x, y]]}` adds a free-standing wall (`type: railing, railing: glass|metal|wood`: a metre-high railing instead, for galleries and stair edges). House
defaults: `walls: {exterior: 0.36, interior: 0.12, party: 0.24}`.

### Stairs

Steps between rooms on different floor heights of one level (`floor_level`), or from the garden
(it lies a slab, 0.25 m, below the house's floor) up to a door: the same entry with `to` = `from`,
standing in the lower room against the edge of the higher one or under the door to it, about 0.3 m
deep per step: `{id: steps, rect: [6, 2, 0.6, 1.6], from: ground, to: ground}`. Leave out `up`:
direction, height, number of steps and finish follow the floors; `turns: 1` makes an L. Rooms open
to each other at different heights usually want such steps.

`vertical: [{id, rect, from: <level id>, to: <level id>}]` on the house. The stairwell's
rectangle is where the stairs stand; the floor above gets a hole there. Stairs in flights turn
`turns` quarter turns: 0 straight (default), 1 an L, 2 a U, 3 round a well (four flights, for
tall storeys); `turn: landing|winders` (each turn flat, the default, or turning steps).
`shape: spiral` (round a post, in a square stairwell) or `curved` (a half ring with an open
middle, a hall stair) instead; `l_turn`/`u_turn` are older names for 1 and 2 turns.
`up: east|west|north|south` (the direction the first flight climbs; default along the
longer side), `start` (turning stairs: the side the first flight runs along; the flights, a
spiral or a curved stair turn away from it), `entry` (metres of floor before the first step),
`railing: glass|metal|wood` (a handrail on the open side; none against a wall; upstairs, a
railing round the well's open edges, except where one steps off), `treads: open|solid` (open:
floating steps with gaps, the default; solid: closed down to the floor), `stringers:
sides|centre|none` (open steps in flights: a board each side, one under the middle, or none;
default a steel carrier under each step), `finish` (the steps'
finish, any floor finish: wood by default, concrete, tile_white…).

### Furniture

Optional, per room: `furniture: [{type, at, rotation, size, height, mount, model, finish,
accent, options, entity, readings}]`.

- `type`: one of the furniture types in the catalogue (decides the plan symbol and
  defaults). `at` is the piece's centre (room coordinates). `rotation` in degrees
  clockwise; 0 means the piece's back is to the **north** (a sofa at 0 faces south).
- `size: [width, depth]` and `height` in metres (default by type or model).
- Hedges, fences, paths and streams (`hedge`, `fence`, `garden_path`, `water` with
  `model: modern:stream`) can follow a line instead:
  `line: [[x, y], …]` (room coordinates, two or more points at least 0.2 m apart),
  `smooth: true` to round its corners; `size`'s depth is then its thickness and `at` its handle
  (e.g. the line's middle). A hedge beside a winding path takes the path's line moved sideways.
  A stream's `options.style`: `brook`, `rocky`, `canal` or `dry` (a dry creek bed).
- Ponds, pools, flower beds and paths (`water`, `flower_bed`, `garden_path`) can fill a shape
  of their own: `area: [[x, y], …]` (its corners, three or more, room coordinates),
  `smooth: true` for round shapes (a kidney-shaped pond or pool); `at` stays its handle (its
  middle). Water is `type: water`: `modern:pond` (`options.edge`: `stones`, `coping`, `reeds`),
  `modern:stream`, and the pools `pool_inground`, `pool` (above ground, `options.style`:
  `rectangular`, `frame_pool`, `steel_wall`, `inflatable`) and `paddling_pool`. A path is
  `modern:path_paving` with `options.surface` `paving`, `stepping`, `boardwalk` or `gravel`; of its own
  shape it is a terrace, crazy paving, a deck or a gravel garden.
- `mount`: `floor`, `wall` (back against a wall, `elevation` above the floor) or `ceiling`.
  A floor piece with an `elevation` stands that high: the editor writes it for small
  things put on a worktop, table, desk or shelf (a toaster at `elevation: 0.91`).
- `model` picks how it looks: `modern:<kind>` (a built-in piece drawn to its size, with
  `finish` and, for pieces with a second colour, `accent`: legs, frame, shade),
  `polyhaven:<id>`, `custom:<id>` or `builtin` (simple shapes). Without one, the type's
  default piece. Use `modern:` pieces; kinds, sizes, finishes and accents are in the
  catalogue.
- `options`: choices a `modern:` piece offers, as listed in its catalogue `options` (the
  first value is its own and need not be written). A kitchen's base units are all
  `modern:kitchen_base`: `top` is `none`, `sink`, `hob_gas`, `hob_ceran`, `hob_electric` or
  `hob_downdraft`; `fronts` is `drawer_door`, `door`, `drawers_2`, `drawers_3`,
  `panel_drawer`, `oven`, `dishwasher_integrated`, `dishwasher_semi`, `dishwasher_free`, `washer`, `dryer` or
  `shelves`; `handle` is `bar`, `knob`, `handleless` or `push`,
  e.g. `options: {top: sink, fronts: panel_drawer, handle: handleless}`. Tall units are all
  `modern:kitchen_tall`, `fronts` `doors`, `drawers_doors`, `dishwasher` (raised), `oven`,
  `oven_microwave`, `oven_steam`, `coffee`, `fridge`, `fridge_freezer`, `apothecary` (a pull-out
  larder) or `niche`. A kind's `widths` and `heights` are the
  sizes it is made in; any size still works. Where a kind's choices differ
  in size (`modern:bicycle`, `style` `touring`, `electric`, `cargo`, `kids`), the catalogue gives each
  one's in `sizes`: write it as `size` and `height`. `modern:kitchen_panel` is a side panel (2 cm)
  for a unit's open side, in its own colour. Kitchen units with one door take `hinge` `left`
  (the default) or `right`. A wardrobe is a frame like a kitchen unit: `modern:wardrobe`, one
  door per half metre, `fronts` `doors`, `drawer_doors`, `drawers_2_doors`, `drawers_3_doors`,
  `door_shelf_door`, `doors_top` (top cupboards), `glass`, `shelves` or `rail` (open, with
  clothes), `mirror` `none` or `doors`, `handle` and `hinge`; put frames side by side.
  Trees grow from their height (1 m: a sapling with a few twigs; 15 m: a giant; make the
  size about 0.9 × the height for a broadleaf tree, 0.37 for a conifer, 0.6 for a palm):
  `modern:tree_deciduous` with `species` `oak`, `maple`, `japanese_maple`, `linden`, `cherry`
  (pink), `cherry_white`, `apple`, `magnolia`, `birch`, `ginkgo`, `willow`, `beech`, `horse_chestnut`,
  `poplar`, `rowan`, `pear`, `fig`, `persimmon`, `olive`, `holm_oak`, `lemon`, `orange`, `crape_myrtle`,
  `jacaranda` or `eucalyptus` and `season`
  `auto` (follows the date: blossom, leaves, autumn colours, bare), `budding`, `blossom`,
  `summer`, `fruit`, `autumn`, `falling` or `winter`; `modern:tree_conifer` with `species`
  `spruce`, `fir`, `pine`, `black_pine`, `stone_pine`, `cedar`, `larch` (follows the seasons too) or
  `cypress`; `modern:tree_palm` with `species` `coconut`, `date` or `fan`.
  A tree's own measures, where they are known, as numbers in its `options` (left out, they follow
  its height): `age` 0 (young) to 100 (old, gnarled; not years), `trunk` (its thickness in metres, e.g. 0.45),
  `crown_from` (metres from the ground to its crown), and `crown: fill` with `size` the crown's
  real width (else a narrow species fills only part of its size). Palms take `trunk` only.
  Bushes grow the same way (0.3–4 m, about as wide as tall): `modern:shrub` with `species`
  `cherry_laurel`, `boxwood`, `hibiscus`, `rose`, `hydrangea`, `rhododendron`, `lilac`, `forsythia`,
  `camellia`, `oleander`, `bougainvillea`, `buddleia`, `holly`, `juniper`, `yew`, `smoke_bush`,
  `blueberry`, `redcurrant`, `raspberry`, `bamboo`, or the grasses `pampas_grass`, `miscanthus` and `flax`,
  and `season` as a broadleaf tree's.
  Hedges: `modern:hedge_trimmed` (clipped, `species` `privet` by default, `hornbeam`, `beech`, `yew`,
  `thuja`, `cherry_laurel`, `boxwood`, `photinia`, `holly`) or `modern:hedge_leafy` (natural,
  `cherry_laurel` by default, `privet`, `hornbeam`, `beech`, `hawthorn`, `photinia`, `holly`, `yew`,
  `thuja`), `season` as a tree's (a clipped hornbeam or beech keeps its dry leaves in winter), `variant` 1–9.
  A `modern:flower_bed` is planted with `species` `mixed` (a border, tall at the back), `tulip`,
  `daffodil`, `crocus`, `iris`, `allium`, `peony`, `poppy`, `foxglove`, `lavender`, `coneflower`,
  `sunflower` or `dahlia`, flowering in its weeks (`season` as a tree's, `auto` by the date); give
  it the flower's height (a tulip's 0.4, a sunflower's 1.8). Its finish colours the flowers
  (`terracotta` their own, `pink`, `white`, `blue`), `edging` `timber`, `stone` or `none`.
  Each takes `variant` `1`–`9`: the same tree grown another way. A `modern:picture_frame`
  takes `picture` (a photo's file name, uploaded in the editor) and `options.frame` `glass`,
  `painting`, `canvas`, `acrylic` or `poster`.
  At home: a rug's `pattern` (`modern:rug`, `rug_round`, `rug_runner`, `outdoor_rug`) is `border`,
  `plain`, `stripes`, `check`, `diamonds`, `arches` or `rings`, as its catalogue lists; `modern:curtains`
  take `fabric` `drapes`, `sheer` or `both` and `side` `both`, `left` or `right`; sofas `cushions`
  `scatter`, `none` or `throw`; desks `setup` `monitor`, `dual`, `laptop` or `empty`; a
  `modern:kitchen_island` `top` `none`, `sink`, `hob_ceran`, `hob_gas` or `hob_downdraft`; a
  `modern:kitchen_hood` `style` `chimney`, `angled` or `flat`; a `modern:wall_clock` `face` `lines`,
  `numbers`, `roman` or `plain`; a `modern:bean_bag` `shape` `sack` or `lounger`.
  In the garden: a `modern:raised_bed` `plants` `mixed`, `lettuce`, `tomatoes`, `herbs`,
  `strawberries` or `flowers`; a `modern:sandbox` `roof` `open`, `lid` or `canopy`; parasols `cloth`
  `open` or `closed`; a `modern:trampoline` `net` `with` or `without`.
- `modern:neon_sign` says what you like with `options.sign: text` and `text: Game over` (40 characters at most).
- `modern:light_tiles` (a wall lamp of tiles, like Nanoleaf's): `options.shape` `triangles`, `hexagons`, `squares` or
  `lines`, and `tiles: [[0, 0], [1, 0], [1, 1]]`, the column and row of each in its lattice; `size` and `height` are those of all
  of them together. Leave `tiles` out for a ready figure; the user lays them out in the editor.
- `entity`: what the piece is in Home Assistant, and the card shows its state: a lamp's
  `light.…` glows, a TV's `media_player.…` lights its screen, a fireplace's `switch.…`
  burns, a fan's `fan.…` or an air conditioner's `climate.…` turns and shows heating or
  cooling, a washer's power `sensor.…` runs its drum, curtains follow a `cover.…`, a
  `modern:garden_gate` swings open and a `modern:sliding_gate` runs back with its `cover.…`
  (as far as it is open), contact `binary_sensor.…`, `switch.…` or a lock that opens it.
  What a piece does follows its catalogue `tags` (each kind lists them): `screen` shows
  the cover art of what plays, `speaker` pulses with the music, `vehicle` is drawn only
  while its `device_tracker.…`/`person.…` is home, `bin` tells its pickup day (a days
  sensor), `plant` a `plant.…` problem, `mailbox` post (a binary sensor), `appliance` its
  time left (a duration sensor, or a timestamp sensor of when it is done, like Home Connect's).
- `readings: [sensor.…]`: values in a note above the piece, e.g. a car's charge and range; a
  time-left sensor (duration or finish time) counts down ("42 min left").
- `visible_when: input_boolean.…`: the piece is only there while that entity is on (a guest
  bed); also a schedule, calendar, binary sensor or switch.
- `visible_during: christmas`: the piece is only there in that season: christmas (Advent to
  Epiphany), new_year, lunar_new_year, valentines, carnival, st_patricks, holi, easter,
  passover, ramadan, eid_al_adha, pride, independence_day_us, mid_autumn, halloween,
  day_of_the_dead, diwali, thanksgiving, sinterklaas, hanukkah, spring, summer, autumn,
  winter (the last four turn round in the southern hemisphere), or days of the year as
  `"12-01/01-06"`. With `visible_when` too, both must hold. The Seasonal pieces (Christmas
  tree, pumpkin, menorah…) are meant for this.
- `info: {…}`: what the people in the house should know about the piece (the house book,
  see below).

### The house book (optional)

Pieces, rooms and openings can have `info`: what the people in the house should know
about them. Add it when the user tells you such things (where the water shutoff is, how a
device works, a warranty date); don't invent it.

```yaml
info:
  name: Main water shutoff        # pieces and openings (rooms have name)
  note: Behind the boiler. Turn the yellow handles across the pipe to close.
  notes:                          # more notes, each on its occasion (all optional but text)
    - {text: "**Leak!** Close this valve now.", when: binary_sensor.…}   # while it's on
    - {title: Before the frost, text: "Drain the spigot.", during: "10-15/11-15"}   # season or days
    - {title: For the plumber, text: "22 mm pipe", private: true}
  links: [{title: Manual, url: "https://…"}]   # only http(s) addresses
  facts: {model: X200, installed: "2019-04"}   # any names, a text or number each
  tasks:
    - {task: Winterize the spigots, steps: "…", every: "11-01"}   # every: 1y, 6mo, 2w, 10d or MM-DD
    - {task: Warranty ends, date: "2027-05-01"}                  # or once; never both
  private: true                   # admins only (codes); default: everyone in the house
```

`photos: [file.jpg]` names photos uploaded in the editor; never invent or rename them (keep
the ones there when you change an entry). Quote
dates and days of the year. A task needs `task` and exactly one of `every` or `date`.
`note`, a note's `text` and `steps` are Markdown (bold, lists, links); pictures only from
Home Assistant's www folder, `![what](/local/file.jpg)`, and only ones the user names. A
note's `when` takes the entity ids in the context (a leak sensor for "if water leaks…"),
`during` the same values as `visible_during`.

### Your own pieces (optional)

When nothing in the catalogue fits, the house can bring its own pieces, built from simple
shapes, and furniture uses them as `model: piece:<id>` (placed at the piece's size unless the
furniture gives `size`/`height`, then stretched):

```yaml
pieces:
  - id: tv_unit
    name: TV unit
    size: [1.8, 0.4, 0.5]            # width, depth, height in metres
    parts:                           # box, cylinder, taper (top: 0…1 of its bottom), sphere
      - {shape: box, size: [1.8, 0.4, 0.45], finish: oak}
      - {shape: cylinder, size: [0.06, 0.06, 0.05], at: [-0.8, 0.15, 0.45], finish: "#222222"}
      - {shape: taper, size: [0.3, 0.3, 0.25], at: [0.6, 0, 0.45], top: 0.5, finish: white, glow: true}
```

`at` is a part's bottom centre: metres right, towards the front and up from the piece's bottom
centre (front is the side a placed piece faces). `rotate` turns a part (degrees clockwise),
`finish` is a finish name or a colour, `glow: true` lights a part with the light the piece is
linked to.

### Energy and robots (optional)

`energy: [{kind: solar, roof: south}, {kind: battery, level: ground, at: [x, y]}, {kind:
grid, …}, {kind: device, name, power: sensor.…, level, at}]` (plan coordinates; sensors
default to Home Assistant's energy settings). Any item can add `details: [sensor.…, {entity:
sensor.…, name: Hot water}]`: more readings in its callout (a heat pump's COP, hot water…). `robots: [{entity: vacuum.…, level, dock:
[x, y]}]`. A live position needs `position: {attribute: …}` (map coordinates in an
attribute), `{service: roborock.get_vacuum_current_position}` (Roborock) or GPS, and two
calibration `points` set in the editor. `sections: [{id, name, line: [[x, y], [x, y], …], look:
north|south|east|west, depth}]`: views of the house like an architect's section: on every
floor the card shows the rooms the line passes through, whole, seen from the front (looking
`look`; furniture against the front wall as an outline); the line runs across the look direction.
More points make a stepped cut (stretches across joined by steps straight back or forth, never
back across) that catches rooms not in one line; `depth` (metres) draws what lies further back
faded. Every room should be shown by some section: cut through, or within a depth.

## Common mistakes

- Rooms that overlap or leave gaps: neighbours must share edges exactly.
- `at` for openings measured from the wrong end (it is the west or north end).
- Furniture `at` in plan coordinates instead of room coordinates.
- Inventing entity, area or floor ids: use only those in the context.
- Levels in the wrong order (bottom first) or a level per area instead of per floor.
- Forgetting `schema: 2`.
- `on:` instead of `date:` in a task (YAML reads a key `on` as true), or both `every` and `date`.
