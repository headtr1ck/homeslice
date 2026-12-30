# The house format (YAML)

A Homeslice house is one short, readable YAML file. The editor reads and writes it, and you
(or an [AI assistant](llm.md)) can write it by hand. The full reference, written for AI
assistants but just as useful for people, is
[`guide.md`](../custom_components/homeslice/guide.md); this page is the short form.

- [Using a YAML house](#using-a-yaml-house)
- [Basics](#basics)
- [Example](#example)
- [Energy](#energy)
- [Robots](#robots)

## Using a YAML house

- **In the editor:** paste it under *House settings* (editor → ⚙ → *Replace the house with
  this YAML*); editor → ⚙ → *Download* gives you the current house as YAML.
- **As a file:** put it in `<config>/homeslice/<house>.yaml` and call the action
  `homeslice.import_files`. Files never overwrite a house edited in the editor unless
  `force: true`.

Broken links (deleted areas, floors, entities) show up under *Settings → Repairs*.

## Basics

Metres; `x` points east, `y` points south (north is up, as on a printed plan). Levels are
listed bottom to top. Walls are generated from the rooms: you never draw them. Every line is a wall centre
line: the rooms' and the outline's (outside walls are centred on it, half sticking out).

Since 0.1.0 (the first beta) the format only grows: a house saved by one version opens in
every later one. A piece that becomes a choice of another (a drawer unit is now the base
unit with `fronts: drawers_3`) keeps its old name working.

## Example

```yaml
schema: 2
id: home
name: Home
# display_name: All                     # optional: another text or an icon on cards' button for the whole house
outline: { rect: [0, 0, 10, 8] }       # centre line of the outside walls, shared by all levels
                                        # (or outline: auto: the outer edge of each level's rooms)
party_walls: [west]                     # walls shared with a neighbour
# the roof as a level of its own (instead of roof:): parts at any angle, a roof starting lower,
# pieces on it such as solar panels; in the editor: + Roof under the floors, then presets
#  - id: roof
#    kind: roof
#    roofs:
#      - { id: main, rect: [0, 0, 10, 8], shape: gable, ridge: left_right, pitch: 40, offset: -1.2,
#          finish: roof_slate, furniture: [{ type: item, model: modern:solar_panel, at: [3, 6] }] }
#      - { id: wing, rect: [10, 0, 3, 4], shape: shed, ridge: 30, pitch: 12 }   # ridge: up_down or degrees
roof:                                   # optional; drawn by cards with view.roof
  ridge: east_west
  pitch: 35
  shape: gable                  # or hip, shed (one slope, high: north) or flat
  finish: roof_clay             # roof_concrete, roof_slate, roof_shingles, roof_metal, roof_green…
  dormers: [{ side: south, at: 4, width: 1.6, shape: gable }]   # or shape: shed
  windows:                      # roof windows, with an outside shutter and a contact
    - { side: south, at: 2, up: 1.5, cover: cover.roof_window, contact: binary_sensor.roof_window }
north: 0                                # optional: degrees the plan's north side is turned east of true north
weather: weather.home                   # optional: the weather cards can show (their weather: true)
snow_depth: sensor.snow_depth           # optional: how deep the snow lies (cards: snow_depth: true)
inverted_covers: [cover.awning]         # optional: covers that report open/closed the other way round
sections:                               # optional: cuts through the house, a card button each
  - { id: stairs, name: Through the stairs, line: [[-1, 5], [9, 5]], look: north }
  # stepped (stretches across, steps straight back or forth); further back than depth (m): faded
  - { id: hall, name: Hall and stairs, line: [[-1, 2], [4, 2], [4, 5], [9, 5]], look: north, depth: 4 }
robots:                                 # optional: robot vacuums and lawn mowers
  - { entity: vacuum.robo, level: ground, dock: [0.8, 3.3] }   # live position: see the editor
opening_defaults:                       # optional, house-wide per opening type
  window: { sill: 0, height: 2.2 }      # e.g. floor-to-ceiling windows
facade_openings:                        # windows stacked on several floors, defined once
  - side: south
    at: 1                               # metres from the outline's west (or north) end
    width: 2.4
    levels: [ground, first]             # each lands in the room behind it on that floor
    covers: { ground: cover.living_room, first: cover.bedroom }
vertical:
  - id: stairs
    rect: [6, 3, 3, 1.2]
    from: ground
    to: first
    turns: 0                            # quarter turns: 0 straight, 1 an L, 2 a U, 3 round a well
    turn: landing                       # each turn: landing (flat) or winders (turning steps)
    # shape: spiral                     # instead of flights: spiral (round a post) or curved
    railing: metal                      # optional handrail on the open side: glass, metal, wood
                                        # (and upstairs round the well, where no wall is)
    treads: open                        # open (floating, gaps between) or solid (closed to the floor)
    stringers: sides                    # open steps: sides, centre (one under the middle) or none
    finish: wood                        # the steps: any floor finish (concrete, tile_white…)
    up: east                            # direction the first flight climbs
    entry: 0                            # floor before the first step (stairs that start further in)
    # steps: 15                         # how many steps (default: by the height, about 17–19 cm each)
  # steps within one floor, `to` its own level: up to a room with a higher floor_level (against its edge, or under a
  # door to it) or from the garden to a door; height, direction, number and finish follow the floors
  # (up to 0.2 m is a single step: the floor's edge itself, nothing is drawn)
  # - { id: steps, rect: [6, 2, 0.6, 1.6], from: ground, to: ground }
facade: brick_red                       # optional: the outside of the exterior walls
energy:                                 # optional, for the card's energy overlay
  - { kind: solar, roof: south }        # sensors default to HA's energy settings
  - { kind: battery, level: ground, at: [8.5, 1] }
  - { kind: grid, level: ground, at: [9, 1] }
  - kind: device
    power: sensor.heat_pump_power
    level: ground
    at: [9.5, 7.5]
    details: [sensor.heat_pump_cop, { entity: sensor.hot_water_temperature, name: Hot water }]   # more readings in its callout
levels:
  - id: ground
    floor_id: ground_floor              # Home Assistant floor
    # display_name: G                  # optional: another name on its button on cards, or an icon (mdi:home-floor-g); "2" in quotes
    # include_floors: [outside]        # optional: areas of more HA floors on this level
    height: 2.6                         # optional storey height
    # elevation: -1.3                   # optional, a split level: the whole floor exactly this high
    rooms:
      - id: living
        area_id: living_room            # Home Assistant area
        # display_name: Lounge          # optional: another name on its label on cards, or an icon (mdi:sofa); panels and lists keep the area's
        # part_of: garden               # optional: a part of that room (its id, or level/room on another floor): a garden in two
                                        # pieces, a staircase over floors. One name, button and popup on cards; each part keeps
                                        # its shape, floor and pieces, and its own area_id if it has one, else that room's
        # temperature: sensor.lounge    # optional: the sensor that measures this room, or none (only a washing machine
                                        # measures one here). Default: the one chosen in the area's settings, else the
                                        # area's first. Also humidity, carbon_dioxide, pm25,
                                        # volatile_organic_compounds and illuminance
        rect: [0, 0, 6, 8]              # x, y, width, depth (or polygon: [[x, y], …])
        floor: oak_herringbone          # optional finishes: floor, inside walls, one side
        wall: paint_sage
        wall_sides: { north: acoustic_oak }
        floor_level: -0.4               # optional: its own floor height, metres above (+) or below (−) this floor's
                                        # (a sunken room, a garage a few steps down; the ceiling stays)
        lights:                         # optional: the area's lights are placed automatically
          - { entity: light.reading_lamp, at: [1, 2] }   # metres from the room's north-west corner
          - { entity: light.downlights, type: spot, at: [1, 1], spots: [[2, 1], [3, 1]] }  # a row on one light
          - { entity: light.cove, type: strip, at: [0.2, 0.2], to: [4, 0.2], height: 2.4 }  # also: indirect
          - { entity: light.path, type: strip, line: [[0.5, 1], [3, 1], [4, 3]], smooth: true, height: 0.05 }  # along a line, rounded
        cameras:                        # optional: what it sees, red while motion is on; a tap shows it
          - { entity: camera.hall, at: [0.3, 0.3], direction: 135, fov: 90, motion: binary_sensor.hall_motion }
        devices:                        # optional: devices nobody sees (a relay behind a switch): the signal map shows them here
          - { entity: switch.dishwasher_plug, at: [2.4, 0.1] }
        furniture:                      # optional; the editor's library shows every type
          - { type: sofa, at: [3, 6.5] }
          - { type: table, at: [3, 2], rotation: 90 }
          - { type: tv, at: [3, 7.8], rotation: 180, mount: wall, elevation: 1 }  # wall, ceiling
          - { type: item, model: modern:toaster, at: [1, 0.3], elevation: 0.91 }  # on the worktop (the editor writes it)
          - { type: sofa_corner, at: [2, 3], mirror: true }                    # flipped left to right
          - { type: garden_path, at: [2.5, 2], line: [[0.5, 1], [3, 1], [4, 3]], smooth: true, size: [1, 0.9] }  # hedge, fence, path along a line (rounded); depth = its width
          - { type: water, model: modern:stream, at: [4, 1], line: [[2, 1], [4, 0.5], [6, 1.5]], smooth: true, size: [1, 0.7], options: { style: brook } }  # brook, rocky, canal, dry
          - { type: water, model: modern:pond, at: [2, 3], area: [[1, 2], [3, 2.2], [3.2, 3.8], [1.2, 4]], smooth: true, options: { edge: reeds } }  # its own shape (pools, flower beds, paths too); edge stones, coping, reeds
          - { type: sofa, at: [3, 4], model: polyhaven:Sofa_01, size: [1.57, 0.66], height: 0.8 }
          - { type: wardrobe, at: [5, 0.4], model: modern:wardrobe_sliding, finish: walnut, accent: black, size: [2, 0.65], height: 2.2 }
          - { type: kitchen, at: [7, 0.3], model: modern:kitchen_base, size: [0.8, 0.62], options: { top: sink, fronts: panel_drawer, handle: handleless } }
          # base units: top none|sink|hob_gas|hob_ceran|hob_electric|hob_downdraft; fronts drawer_door|door|drawers_2|drawers_3|panel_drawer|oven|dishwasher_integrated|dishwasher_semi|dishwasher_free|washer|dryer|shelves
          # a picture frame with its own picture (uploaded in the editor): { type: item, model: modern:picture_frame, mount: wall, picture: holiday.jpg, options: { frame: canvas } }
          # trees grow from their height: modern:tree_deciduous species oak|beech|maple|japanese_maple|linden|horse_chestnut|birch|poplar|willow|rowan|ginkgo|magnolia|cherry|cherry_white|apple|pear|fig|persimmon|olive|holm_oak|lemon|orange|crape_myrtle|jacaranda|eucalyptus, season auto|budding|blossom|summer|fruit|autumn|falling|winter;
          #   modern:shrub (bushes) species cherry_laurel|boxwood|hibiscus|rose|hydrangea|rhododendron|lilac|forsythia|camellia|oleander|bougainvillea|buddleia|holly|juniper|yew|smoke_bush|blueberry|redcurrant|raspberry|bamboo|pampas_grass|miscanthus|flax, season as a tree's
          #   modern:hedge_trimmed (clipped) species privet|hornbeam|beech|yew|thuja|cherry_laurel|boxwood|photinia|holly; modern:hedge_leafy (natural) species cherry_laurel|privet|hornbeam|beech|hawthorn|photinia|holly|yew|thuja; season as a tree's
          #   modern:flower_bed species mixed|tulip|daffodil|crocus|iris|allium|peony|poppy|foxglove|lavender|coneflower|sunflower|dahlia, season as a tree's, edging timber|stone|none; its height the flower's
          #   modern:tree_conifer species spruce|fir|pine|black_pine|stone_pine|cedar|larch|cypress; modern:tree_palm species coconut|date|fan; all variant 1-9
          #   a tree's own measures (else they follow its height): age 0-100 (young to old, not years), trunk (thickness, m), crown_from (m above the ground), crown: fill (the crown exactly as wide as size); palms: trunk
          - { type: tree, at: [4, 4], model: modern:tree_deciduous, size: [5, 5], height: 6, options: { species: oak, age: 90, trunk: 0.7, crown_from: 2, crown: fill } }
          # wardrobe frames (modern:wardrobe): fronts doors|drawer_doors|drawers_2_doors|drawers_3_doors|door_shelf_door|doors_top|glass|shelves|rail; mirror none|doors; hinge left|right (single doors, kitchen units too)
          # tall units (modern:kitchen_tall): fronts doors|drawers_doors|dishwasher|oven|oven_microwave|oven_steam|coffee|fridge|fridge_freezer|apothecary|niche
          - { type: car, at: [2, 3], model: modern:car_estate, entity: device_tracker.car, readings: [sensor.car_battery, sensor.car_range] }  # only while home
          # finish and accent also take textures from outside: polyhaven:<texture>, or a picture uploaded in the editor and
          # how many metres wide it is: photo:<file>@<metres> (default 1). Floors, walls and roofs take both, too
          - { type: rug, at: [3, 6], size: [2.4, 1.7], finish: "photo:kilim-0123456789abcdef.jpg@2.4" }
          # a neon sign: options sign heart|bolt|star|cactus|text, and with text what it says (40 characters at most)
          - { type: wall_lamp, at: [5, 0.2], model: modern:neon_sign, size: [0.8, 0.04], height: 0.36, elevation: 1.5, finish: pink, entity: light.neon, options: { sign: text }, text: Game over }
          # light tiles as they hang on the wall: options shape triangles|hexagons|squares|lines, turn level|upright (the whole lattice a
          # quarter round); tiles: [column, row] of each in its lattice (default: a figure of a few; the editor lays them out)
          - { type: wall_lamp, at: [3, 0.2], model: modern:light_tiles, size: [0.45, 0.03], height: 0.3, elevation: 1.4, entity: light.tiles, options: { shape: squares }, tiles: [[0, 0], [1, 0], [2, 0], [1, 1]] }
          # model: modern:<kind> | polyhaven:<id> | custom:<id> | builtin (default: the card's style)
          - type: item                  # what to know about a piece: the house book (see below)
            model: modern:fuse_box
            at: [0.3, 7.9]
            mount: wall
            info: { name: Fuse box, note: "Main switch on the left.", links: [{ title: Manual, url: "https://example.com/fuses.pdf" }] }
        info: { note: "Paint: Farrow & Ball No. 2005", facts: { floor: oak } }   # rooms and doors/windows too
      - { id: kitchen, area_id: kitchen, rect: [6, 0, 4, 8], floor: terrazzo, wall: tile_subway }
      - { id: garden, area_id: garden, kind: outdoor, rect: [0, 8, 10, 6], awning: cover.awning }
        # terrain (optional): heights at its corners (NW, NE, SE, SW for a rect) and points inside;
        # reach keeps a point's mound local: ground: { corners: [0, 0, -1.5, -1.5], points: [{ at: [3, 2], height: 0.4, reach: 1.5 }] }
    walls:
      - { between: [living, kitchen] }  # no wall here (open plan); side: north opens one side only
      # - { between: [living, kitchen], along: [[3, 4], [5, 4]] }   # or just the wall on this line
    openings:
      # at = metres from the room's west end (north/south sides) or north end (east/west sides)
      - { room: living, side: south, at: 1, width: 2.4, cover: cover.living_room, blind: cover.living_blind, blind_style: venetian }
      - { room: living, side: west, at: 1, width: 1.2, contact: binary_sensor.living_window, tilt: binary_sensor.living_window_tilt }  # tilted told from open
      # an outside venetian blind (raffstore): cover_style: venetian; a motorised window: contact: cover.… (device class window)
      # a gable's triangle window: style: triangle, tip: 0.5 (0 the left end … 1 the right, seen from the room)
      - { room: living, side: south, at: 5, width: 0.9, type: door, hinge: right, swing: out }  # style: double, sliding, lift_slide, folding, barn, dutch, pivot, fixed, hung, round, arch
      # how it looks: design (panels_6, slats, bar, grid, shoji …), color, head (arch, fanlight, transom), a window's shutters
      - { room: kitchen, side: east, at: 1, width: 1.05, height: 2.6, type: door, design: panels_6, head: fanlight, color: black }
      - { room: living, side: west, at: 4, width: 1.2, style: double, design: cross, shutters: green }
      - { room: kitchen, side: north, at: 1.5, width: 1, type: door, lock: lock.back_door }  # a smart lock: a tap locks
  - id: first
    floor_id: first_floor
    rooms:
      - { id: bedroom, area_id: bedroom, rect: [0, 0, 10, 8] }
```

## The house book

Pieces, rooms and doors/windows can say what the people in the house should know about
them: where exactly something is and how to handle it, links, facts and tasks. Maintenance
is one use; guest info, inventory and warranty, safety and renovation notes are others.
Everyone in the house sees it on the card, except what is `private`.

```yaml
info:
  name: Main water shutoff            # pieces and doors/windows (a room has its own name)
  note: Behind the boiler, left of the pipe. Turn the yellow handles across the pipe to close.
  notes:                               # more notes, each on its occasion
    - text: "**Water is leaking!** Close this valve now: handles across the pipe."
      when: binary_sensor.basement_leak   # while it's on (like a piece's visible_when)
    - title: Before the frost
      text: Close the valve, then open the outside spigot to drain it.
      during: "10-15/11-15"            # a season or days of the year (like visible_during)
    - title: For the plumber
      text: 22 mm copper pipe, valve model X200.
    - text: Alarm code 1234
      private: true                    # per note too
  photos: [main-water-shutoff-3f9a0c1d2e3b4a5c.jpg]   # uploaded in the editor (its House book section)
  links: [{ title: Manual, url: "https://example.com/valve.pdf" }]
  facts: { model: X200, serial: "A1B2", installed: "2019-04" }   # any names, a text or number each
  tasks:
    - { task: Winterize the spigots, steps: "Close the valve, then open the spigot to drain.", every: "11-01" }
    - { task: Check for drips, every: 6mo }        # every: 1y, 6mo, 2w, 10d or a day of the year
    - { task: Warranty ends, date: "2027-05-01" }  # or once, on a day
  private: true                        # only admins see it (alarm codes and the like)
```

A `private` entry or note never leaves Home Assistant for someone who isn't an admin: the
card, the HTTP API and their AI assistants get the house without it. The integration's
diagnostics file leaves it out for admins, too, as such files are shared in issues; the rest
of the house is in there.

The card shows the notes that apply now, the most pressing first: one whose entity is on
(the leak), then the season's, then the plain `note` and the others.

`note` and a task's `steps` are Markdown: **bold**, *italic*, lists, headings, links
(`[manual](https://…)`, `mailto:`, `tel:`) and pictures. Pictures come from Home
Assistant itself, its `www` folder (`<config>/www/valve.jpg` is `/local/valve.jpg`), so the
house book stays local:

```yaml
info:
  note: |
    **Main water shutoff**, behind the boiler.

    - Turn the yellow handles across the pipe: closed.
    - Along the pipe: open.

    ![The valve, closed](/local/house/valve.jpg)
```

A picture on another site isn't loaded; it shows as a link to it.

Photos are uploaded in the editor's *House book* section. Home Assistant keeps them small
(1600 px), turns them upright and drops what the camera adds (such as where the photo was
taken). Only someone logged in to Home Assistant can open them, and a `private` entry's only admins; they are part of Home Assistant's backups and of Homeslice's own backup. The card
shows an entry's photos; a note can show one where it fits, by its file name:
`![The valve, closed](main-water-shutoff-3f9a0c1d2e3b4a5c.jpg)` (the editor's *Into the
note* button writes that).

In the editor, the inspector of a piece, room or door/window has a *House book* section;
editor → ⚙ → *House book* prints all of it, per floor with the plan.
Quote dates (`"2027-05-01"`): Home Assistant's YAML reads unquoted ones as dates, which
works too, but quoted ones read the same everywhere.

## Energy

`energy:` lists solar (on a roof side), battery, grid and power-measured devices for the
card's [energy overlay](card.md#energy), at plan coordinates on a level. Sensors default to
Home Assistant's energy settings; `details:` adds more readings to an item's callout.

## Robots

A garden shed, a detached garage or a garden house: draw its rooms (kind `room`) apart from
the house, wholly outside the outline. Such a group of rooms is a building of its own, with
outside walls (never a party wall), a floor slab and a low shed roof. One of its rooms can
set the building's roof and walls (the editor shows them in that room's panel):

```yaml
      - id: shed
        rect: [15, 14.4, 3, 2.4]
        building:
          roof: gable                   # shed (default, 8°), gable, hip or flat
          pitch: 25                     # degrees
          roof_finish: roof_metal       # default: the house's roof
          thickness: 0.1                # outside walls, metres; default: the house's
          facade: wood_cladding         # outside walls' finish; default: the house's facade
      - id: carport
        rect: [15.2, -4.5, 3, 5.5]
        building: { open: true, roof: flat }   # a roof on posts, no walls
```

Such a building can have upper floors, like a garage with a loft: draw the loft as a room on
the next level over the garage, and stairs between them like the house's. Its settings, set on
a room of any of its floors, count for all of them, and the roof sits on its top floor.

`robots:` places robot vacuums and lawn mowers with their dock. A live position is set up
in the editor, and so is `map:` (the robot's map picture on the card while it cleans:
`{entity: image.…, size: [w, h], origin: [x, y], scale: 0.0125, rotation: 0}`); see
[robots](robots.md).
