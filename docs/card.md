# The Homeslice card

The card shows a house on a dashboard as an exploded isometric 3D model, a tilted plan or a
flat 2D floor plan, live with Home Assistant's states. Add a **Homeslice** card to a
dashboard; its visual editor shows a small preview: turn it into the angle you want, then
pick the look. Summaries (entities as badges) and other cards are added there too and
placed by dragging them in the preview, over the house or into the box below it.
Everything below can also be set in YAML.

The card needs no extra dashboard resource: the integration serves it.

- [What the card shows](#what-the-card-shows)
- [Using it](#using-it)
- [All options](#all-options)
- [A room's panel in columns](#a-rooms-panel-in-columns)
- [Popups of your own](#popups-of-your-own)
- [A card for one room](#a-card-for-one-room)
- [Controls](#controls)
- [Signal map](#signal-map)
- [What needs doing, on the plan](#what-needs-doing-on-the-plan)
- [Energy](#energy)
- [Show a room on request](#show-a-room-on-request)
- [Actions in other cards](#actions-in-other-cards)
- [Announce something](#announce-something)

## What the card shows

- **Live house:** lights glow in their colours (spots, strips, indirect light, light
  through the windows at night) and run their effects (a colour loop turns, a breathing light
  pulses, a candle flickers, a strobe flashes; a steady light with *reduce motion* on), blinds, shutters, awnings, curtains and garage doors move
  with their covers, doors swing and windows tilt with their contacts (an open one is outlined
  in orange, seen through walls and awnings; on the plan and the tilted plan every door and
  window is drawn and can be tapped: a cover opens or closes, a lock locks or unlocks (a long
  press: *Open door*, for locks that unlatch), a contact shows its details), devices show their
  state, people stand in their rooms, robot vacuums drive around with their dock's warnings
  (see [robots](robots.md)).
- **On the plan:** readings on the room labels, a heatmap (temperature, humidity, CO₂,
  PM2.5, the signal of Wi-Fi, Zigbee and Z-Wave), presence, leak/smoke/gas alarms, a window open in the rain, notes for bin day,
  thirsty plants, post and an appliance's time left, cameras with what they see.
- **Energy:** solar, battery, grid and devices with animated power flows and their readings.
- **Around the house:** the real sun and its path today, weather (rain, snow, fog), a
  garden with trees and hedges, balconies and roof terraces.
- **3D, 2.5D and 2D from one house:** the same house is an exploded 3D model, a tilted
  plan, a flat floor plan or all floors side by side — switch per card, not per drawing.
- **Made for wall tablets:** it draws only when something changes, has a low-quality mode
  for old tablets, kiosk options (back to the start view, dim at night, a clock), and HA's
  own cards and actions everywhere you tap.
- **In seven languages**, with number formats as your HA settings say.

## Using it

Tap to switch, drag to dim, long press for details; a TV or speaker opens a media panel
(play, volume, sources); room panels with HA's own cards; shortcut buttons; layers viewers
switch; time travel through the last day; walk through the house at eye level; the card
flies to what happens (a doorbell) or to what you ask Assist for ("Show the kitchen").

Pieces, rooms and doors/windows with a [house book](yaml.md#the-house-book) entry show it:
A long press on a window whose shutter tilts, or on a motorised window, opens its controls:
open, close, how far and the tilt, with its shutter and blind beside it. Tilted windows show
tilted in at the top (with a [tilt sensor](yaml.md)), open ones swung open, and an outside
venetian blind's slats turn as its tilt says.

a tap on such a piece or door (one not linked to an entity) opens its notes, facts, tasks
and links, the most pressing note first (a leak sensor that is on: how to close the
valve); a long press on a linked piece opens its entry, with a button to its details; a
room's panel shows the room's entry and lists what in it has one. The search button (top
right) finds rooms and what the house book knows ("plumber", "water shutoff"), goes to the
floor and opens it.

Tap a room's lamp to switch its lights (on a picked floor, rooms with several lamps get
one toggle per lamp), tap a room for a popup with its devices (including the blinds and
contacts of its windows), pick a floor to lift the floors above away. Hovering a floor
highlights it and makes the floors above see-through. A house with sections (drawn in the
editor with the Section tool) has a button for each, like an architect's section: on every
floor, the rooms its line passes through, whole and seen from the front (their front walls
gone, the doors and windows in them dashed outlines; doors and windows in side walls a sign in
the wall; furniture whole, what stands against or hangs on the removed front wall an outline).
Walls and slabs it cuts are solid. Doors and windows stay tappable
and show their state. The rooms shown keep their labels (a room's lights switch from its
label) and light up from their lamps; people, robots and notes show in those rooms only. Again (or a floor) shows the whole house. A section with a depth draws
what lies further back faded. Swipe sideways to go to the next section (unless dragging turns
the house). On a floor plan (`mode: plan`, one floor at a time) a section is drawn like the
plan: flat, straight from the side, in the plan's colours; again goes back to the floor's plan.

## All options

```yaml
type: custom:homeslice-card
house: home                    # the house id
roof: toggle                   # the roof: show, hide, or a roof button for the viewer: toggle (shown at first) or
                               #   toggle_hidden (hidden at first); the choice stays on that device
room_labels: toggle            # the rooms' labels: show (default), hide (rooms with an alert keep theirs), or toggle:
                               #   a labels button, hidden at first on a phone (a card up to 640 px wide), kept on that device
controls: []                   # the buttons on the card in groups of your own, see Controls below; without it, the options here
                               #   and walk, menu, all_off, time_travel, buttons… put them where they usually are
remember: false                # true: each device keeps the mode and look last chosen with controls:
controls_corner: bottom_left   # where the controls are (turning, walk, time travel, layers, roof, labels): bottom_left,
                               #   bottom_right, top_left or top_right; past the floors, weather, buttons, summaries or cards there
controls_direction: horizontal # the controls in rows (horizontal) or columns (vertical, e.g. along a phone's edge)
interactive: false             # true: drag to turn, scroll/pinch to zoom, two fingers move, double-click to reset;
                               #   buttons turn, show from above or tilted, and keep a start view on this device
reverse_drag: none             # dragging sideways turns the house along with your hand; mouse, touch or both: the other way round
                               #   with the mouse, with one finger, or with either
energy: false                  # true: energy overlay (shows the roof unless view.roof: false)
rooms: [kitchen, dining]       # only these rooms (ids; level/id where two floors use one; or area ids) or floors (ground): a card
                               #   for one room, a few or a floor; only they are drawn, listed and switched (see below)
mode: 3d                       # or plan: a drawn floor plan from above (dark walls, door swings),
                               #   or tilted: a plan at an angle with low walls; both one floor at a time
                               #   or side: a plain 2D side view of every room at once (each floor's
                               #   rows of rooms side by side, at their real heights); turn it on the card
side_look: north               # side view: the way it looks at first (default: from the overview's side)
plan_turn: 0                   # plan: turned clockwise by 90, 180 or 270 degrees, e.g. so a long house fills a wide
                               #   screen; the 3D house, the other modes and what is north stay as they are.
                               #   { one: 90, all: 0 }: one floor and all floors side by side each their own way
floors: one                    # plan only: all starts with every floor at once, side by side (the floor buttons
                               #   switch between one floor and All floors either way)
sun: true                      # light from the real sun (sun.sun), darker at night
lamp_brightness: 1             # how strong lamps light their rooms (0.1 to 2.5)
sun_brightness: 1              # how strong the daylight is (0.1 to 2.5): 0.7 lets lit rooms stand out more by day
look: day                      # or night (dark, glowing outlines), auto (night after sunset),
                               #   white (a white model) or blueprint (dark blue, glowing edges)
accent: "#4fc3f7"              # the night look's outline colour
presence: true                 # mark rooms with motion/occupancy/presence; leak, smoke and gas alarms always show
lux: false                     # true: rooms as bright as their lux sensor reads (dark rooms look dark), with the reading
quality: auto                  # low: for weak wall tablets (no shadows, plain colours, simple furniture); high; auto picks
heatmap: temperature           # optional: tint rooms by temperature (blue cold … red hot), humidity, carbon_dioxide, pm25
                               #   or signal: how well devices are received (Wi-Fi, Zigbee, Z-Wave), see below
heatmap_style: smooth          # rooms (default): one colour per room; smooth (signal's default): blended across the floor
                               #   between the readings (room middles and placed sensor pieces)
signal: zigbee                 # heatmap: signal of one radio only: wifi, zigbee, zwave or thread (default: all)
values: [temperature, humidity, carbon_dioxide]   # readings on the room labels (default: temperature), a dot when out of range
thresholds:                    # optional: own colour steps (labels and heatmap)
  carbon_dioxide: [{ value: 800, color: orange }, { value: 1200, color: red }]
follow: [event.doorbell, binary_sensor.front_door]   # go to the room where these go active (a note says what), then back
follow_alarms: false           # true: also go to leak, smoke and gas alarms
follow_seconds: 30             # how long to stay; nothing moves while someone uses the card
level: ground                  # optional: the floor shown first (plan: default the entrance floor)
view:                          # all optional
  azimuth: 250                 # overview camera: 0 north, 90 east, 180 south, 270 west
  elevation: 38                # degrees above the horizon
  projection: isometric        # or perspective
  explode: 2.6                 # gap between floors in metres
  roof: false                  # draw the roof in the overview
  furniture: detailed          # or simple: boxes instead of models
  cut_walls: front             # which walls are cut down so you can look in: front (the outer ones facing the camera),
                               #   none (all stand) or all (inner walls too, at any angle)
  cut_height: 0.4              # outer walls facing a low camera are cut to this height…
  cut_below: 60                # …while the camera is lower than this (degrees)
  show_outdoor: true           # garden, terrace etc. (drawn see-through)
  offset: auto                 # the house moves out from under the buttons, and gets a little smaller where it has to;
                               #   or your own, [right, down] in per cent of the card's width and height: [10, -5] is
                               #   10 % to the right and 5 % up, 0 (or [0, 0]) the middle, whatever covers the house
  focus:                       # camera when a floor is picked
    azimuth: 180
    elevation: 65
    projection: perspective
  levels:                      # per-floor cameras, by level id
    ground: { elevation: 90, projection: isometric }
room_tap: panel                # a tap or left click on a room (its name, its floor, its button): opens its panel,
                               #   highlight (goes close to it, the house round it stays), isolate (shows only this room)
                               #   or none; highlight and isolate again: back
room_hold: isolate             # a long press (touch) or right click (mouse) there: isolate, highlight, panel or none
room_panel: true               # false: no room panels at all, and rooms do nothing unless told to above
lamp_style: icon               # lamp buttons: a glowing bulb (icon) or a bulb in a dark disc (circle)
search: false                  # no search button (default: shown when the house book has entries)
todo: [todo.chores]            # HA to-do lists whose items show where they name a place (see below)
calendar: [calendar.house]     # HA calendars whose coming events show the same way
calendar_days: 7               # how many days ahead events show
hide: [light]                  # no icons for these entity types: their buttons, notes and markers
                               #   (light, lock, binary_sensor, sensor, vacuum, lawn_mower, person…);
                               #   the house still shows them (lit rooms, open windows)
tooltips: true                 # desktop: hovering a linked piece shows its name, state and when that changed
feedback: true                 # a short note of what a tap or a drag did ("Kitchen: lights off"); false hides it
sensor_timeout: 24             # hours: a door or window contact that sent nothing that long is marked silent
                               #   (default: only when unavailable)
name: hall_tablet              # what actions call this card, to reach it alone (card: hall_tablet; see below)
idle_return: 120               # wall tablets: back to the start view after 2 minutes without a touch
night: "22:00-06:00"           # dim the card at night (or: sun), night_brightness: 0.4
idle_orbit: true               # turn the house slowly while nobody uses it
clock: true                    # a clock in the corner
buttons:                       # shortcuts in the bottom right: scenes/scripts run, lights and switches toggle
  - entity: scene.movie_night
  - entity: script.good_night
    name: Good night
  - entity: light.terrace
    level: ground              # only while this floor is picked
rain: binary_sensor.rain       # warn about open windows while it rains (default: the weather entity)
power_outage: binary_sensor.grid_down   # a warning on the card while it is on
heating: true                  # underfloor heating loops glow while they heat (rooms with underfloor:)
warnings: true                 # a strip of what needs attention (alarms, leaks, jammed locks, silent sensors, robots);
                               #   a tap shows where
climate_hints: true            # humid rooms: "air the room" (when the air outside is drier, from weather:), mould risk from 70 %
badges: true                   # notes above linked pieces: bin pickup today/tomorrow, thirsty plants, post, time left, and
                               #   their readings; power and energy (W, kWh) only while the energy overlay is on, if the
                               #   card lets one switch it (layers: [energy], or a button of your own with energy:)
weather: true                  # its condition and temperature in a corner (tap: forecast), rain, snow and fog: the weather
                               #   chosen in the house's settings, or name one here (weather.home)
weather_effects: true          #   around the house (false: only the badge)
snow_depth: true               # the house's snow sensor (or name one: sensor.snow_depth): that much snow (up to 1 m) on the roofs, the garden and what stands in it (cm, mm, m, in by its unit)
sun_path: true                 # today's sun path as an arc around the house, sunrise and sunset times
time_travel: true              # a button to replay the last day from HA's history (lights, doors, blinds, devices)
all_off: true                  # an Everything off button: lights, fans and media of the floor shown (the house in the overview), 10 s to undo
menu: true                     # a button listing every light and cover of the floor shown or the house, room by room: all off,
                               #   open or close all (never garage doors, gates, windows or awnings), 10 s to undo
walk: true                     # a button to walk through the house at eye level (keys, touch stick, drag to look)
layers: [energy, heating, heatmap, values, presence, climate]   # a layers button: viewers switch these (kept per device)
rules:                         # looks by state, no code: while it matches, a pulsing ring, the piece's colour,
  - entity: binary_sensor.doorbell   # an icon and a text where the entity is (its piece, door, lamp or room)
    state: "on"                #   or above: / below: (numbers), attribute: (read that instead)
    ring: "#ff3b30"
  - entity: sensor.office_co2
    above: 1000
    icon: mdi:molecule-co2
    text: "{state:0} {unit}"   #   {state}, {state:1} (decimals), {unit}, {name}, {attr:brightness}
  - entity: climate.bedroom
    state: heat
    color: "#ff8a3a"           #   tints its linked piece (an AC, a radiator)
summaries:                     # entities as badges in Home Assistant's style, where the house leaves room
  - type: light                #   an entity type, or entities: [light.a, light.b]
    show: rooms                #   rooms: a badge per room (lights' default) · entities: one per entity · count: "3 on"
    style: badges              #   badges (icon, name, state) or icons (icon only)
                               #   no top/left/right/bottom: in a strip below the house (wraps on narrow cards)
  - type: cover
    show: count
    top: 16px                  #   over the house, from the card's edges (px or %)
    right: 16px
    direction: row             #   or column
    levels: [overview]         #   optional: only on these floors (overview: the whole house)
    scope: house               #   rooms it counts: floor (default: the floor shown) or house (always the whole house,
                               #   so its badges stay when you pick another floor; only the card's `rooms:` narrow it)
overlays:                      # other cards on the house card, to use its empty corners
                               #   (without top/left/right/bottom: below the house, with the summaries)
  - card: { type: weather-forecast, entity: weather.home }
    top: 8px
    right: 8px
    width: 300px
    layer: front               # or behind: under the house, just to look at
    levels: [overview]         # optional: only on these floors (overview: the whole house)
people:                        # people in the room they are in (Bermuda, ESPresense: a sensor naming the area)
  - { person: person.alex, room: sensor.alex_phone_area }
  - { person: device_tracker.bello_tag, room: sensor.bello_area, pet: true }   # a pet: small, with a paw
actions:                       # optional: own tap/hold actions for linked pieces and lamps (Lovelace actions)
  light.hall:
    tap_action: { action: more-info }
    hold_action: { action: perform-action, perform_action: script.night_light }
popups:                        # optional, by room id or area id (or popups of your own, see "Popups of your own")
  living_room:
    mode: extend               # or replace
    cards:
      - type: weather-forecast
        entity: weather.home
    # how the panel is laid out, see "A room's panel in columns"
    width: 1100                # at most this wide, in pixels
    columns: 3                 # at most this many columns (default: as many as fit)
    temperature: true          # false: no temperature under the room's name
```

## A room's panel in columns

All of this and the popups below are in the card's editor, too, under *Popups*: choose a room or name a popup of your own,
and put its cards together in Home Assistant's own editor. The preview beside it shows the popup that is open there, smaller but
with its real columns: drag a card there to move it (hold it first on a touch screen), its right edge to make it wider (its `grid_options`), or tap it to edit it.

The cards in a room's panel sit in columns of at least 260 pixels, as many as fit, and below each other on a phone. In
`popups:`, `width` and `columns` set how wide the panel and how many columns there are at most. How wide a card is says
Home Assistant's own `grid_options`, as in its sections view (*Layout* in a card's settings): 12 is one column, 24 two,
`full` the whole row:

```yaml
popups:
  living_room:
    mode: replace              # only these cards
    width: 900
    columns: 3
    temperature: false         # the first card shows it
    cards:
      - type: custom:mushroom-chips-card
        chips: [...]
        grid_options: { columns: full }
      - type: thermostat
        entity: climate.living_room
      - type: media-control
        entity: media_player.tv
        grid_options: { columns: 24 }
```

Cards keep their order everywhere; where there are fewer columns than a card takes, it has the whole row (less than 12 is
one column, and `rows` doesn't count here). For several small cards in one column, put them in a `vertical-stack`. `cards`
can be left out: `kitchen: { columns: 2 }` lays out the panel's own cards.

Several cards in a panel stand on the dashboard's background, with the borders and corners of your theme; a single card has no
border and the popup its colour. For another background, set `homeslice-popup-background` in your theme, for example
`homeslice-popup-background: var(--card-background-color)`.

## Popups of your own

A popup with any of Home Assistant's cards, for the TV and the speakers, the cameras or a graph, opens from a button of
your own in `controls:` (the card's editor offers one for each under *Controls and buttons*). `popup:` says what it shows, laid out as above (`name`, `cards`, `width`, `columns`):

```yaml
controls:
  - position: bottom_right
    items:
      - name: Media
        icon: mdi:speaker
        popup:
          columns: 2
          cards:
            - { type: media-control, entity: media_player.tv }
            - { type: media-control, entity: media_player.kitchen }
```

One that opens from several places has its content under `popups:`, with a name that isn't a room's or an area's, and
`popup:` says that name:

```yaml
popups:
  cameras:
    name: Cameras
    cards:
      - type: grid                          # Home Assistant's own grids and stacks work too
        columns: 2                          #   (this one has two columns on a phone as well)
        square: false
        grid_options: { columns: full }     # the grid gets the whole popup, not one column of it
        cards:
          - { type: picture-entity, entity: camera.door }
          - { type: picture-entity, entity: camera.garden }

controls:
  - items: [floors, { popup: cameras, icon: mdi:cctv }]

actions:
  camera.door:                              # a tap on a linked piece
    tap_action: { action: fire-dom-event, homeslice: { popup: cameras } }
```

Other cards on the house open it the same way (see [Actions in other cards](#actions-in-other-cards)), and automations with
`homeslice.show` and `popup: cameras`.

## A card for one room

`rooms:` makes a card of just some rooms: the kids' room on the tablet in the kids' room, the
kitchen and dining room on the kitchen dashboard. In the card's editor, switch the others off under
*Rooms and labels*, or tap *Only this room*.

```yaml
type: custom:homeslice-card
rooms: [kids]
```

Only these rooms are drawn, with their walls, doors and windows and what stands in them, so such a
card is also much lighter for an old tablet. Everything on the card is about them: labels, lamp
buttons, summaries, warnings, *Everything off* and the lights and covers list. Walls to rooms left
out are lowered towards you like outside walls. The roof, sections and the energy flows belong to the
whole house and don't show. It works in every mode; the start view kept on a device is the card's own.

A floor (its id, or Home Assistant's) is all of its rooms, also those you add later, as it is in the house. In the
card's editor: *Only this floor*. The card then has no buttons for the other floors (with `level: ground` it only starts there):

```yaml
rooms: [ground]                         # or a floor and a room of another: [ground, first/bath]
```

If a room is called the same as the floor, the name means the room; `ground/*` is always the floor.

### What a room's label shows

`rooms:` also says what single rooms' labels show: `name: false` leaves out the name (the lights button,
readings and alerts stay), `values` lists its readings instead of the card's `values`. Written as a map, without
dashes, the card shows every room; in a list, only the rooms listed:

```yaml
rooms:                                  # every room
  garden_2: { name: false }
  kitchen: { values: [temperature, humidity] }
```

```yaml
rooms:                                  # only these two
  - living
  - kitchen: { values: [temperature, humidity] }
```

What a room is called there (`display_name`) and which sensors measure it belong to the
[house](yaml.md), the same for every card. So does the text on a floor's
button (`display_name: G`), and on the one for the whole house (`display_name: All` on the house itself).
Each can be an icon instead: `display_name: mdi:home-floor-g`.

## Controls

`controls:` puts the buttons on the card where you like them, in groups. What is listed is there and
nothing else (the search, the clock and the weather stay options of their own):

```yaml
controls:
  - layout: dropdown             # one button with the floor shown, which opens the list
    items: [floors]
  - position: bottom_left
    items: [turn]
  - position: bottom_left          # the same corner: beside the first where there is room, else above it
    items: [all_off, menu, layers, roof]
  - position: bottom_right
    layout: column
    items:
      - { entity: scene.movie_night, icon: mdi:movie }
      - { entity: light.terrace, level: ground }
```

- `position`: `top_left` (default), `top_right`, `bottom_left` or `bottom_right`, past the clock, the weather,
  summaries and cards there; or `below` the house.
- `layout`: `row`, `column`, `grid` or `dropdown`. Without it, floors in a corner are a column and the rest a row; floors alone in the
  top left become a row above the house on phones. A dropdown shows the floor on its button, or your `name` and `icon`.
  In a grid all buttons have one width. Below the house they share the whole card, each floor's name above its rooms, with at
  most `columns: 4` beside each other (fewer where they don't fit; without it, as many as the floor with the most rooms
  has). In a corner `columns` is how many there are (2 without it), and the buttons get narrower on a phone.
- `style`: `badges` (default) or `tiles`: larger, all of one width, two beside each other on a phone. Its first row has
  the icon and the name, with the temperature or an entity's state below it and whether the room is heating at the end;
  below that are buttons for the blinds and the lights, as a room's `show` lists them, or those of your choice
  ([`buttons`](#buttons-on-a-tile)). The light is a slider: a tap switches, a drag sideways dims. Bars and dropdowns stay as they are.
- `own_line: true`: the group has its line in the corner to itself, the others above or below it.
- `joined`: modes and looks are a bar each, with the one chosen filled in; `false` gives them a button each, `true`
  joins floors too.
- `items`: `floors` (all of them, the whole house and the sections; or `floors: [first, ground, overview]`),
  `modes` (3D, tilted, plan) and `looks` (day, night, auto, white, blueprint), or some of them (`looks: [day, night]`),
  `rooms` (see below), `all_off`, `menu`, `walk`, `time_travel`, `layers` (those of `layers:`, else all), `roof`, `labels`, `turn`
  (with `interactive: true`), and entities as in `buttons:` (`name`, `icon`, `level`, `tap_action`, `hold_action`).

- A button of your own shows a floor and sets options of the card, together: `level` (`overview`: the whole house),
  `mode`, `look`, `energy`, `heating` and `heatmap`. Tapped again, they are as the card says.

  ```yaml
  - position: top_right
    layout: dropdown
    items:
      - modes
      - { name: Blueprint upstairs, icon: mdi:pencil-ruler, level: first, look: blueprint }
      - { name: Energy, icon: mdi:flash, energy: true }
  ```

  Or it does any action, as elsewhere in Home Assistant: `name`, `icon`, `tap_action` and `hold_action`.
- `rooms`: every room, below the house by floor, short floors beside each other where they fit (the floor shown stands
  out). The name opens the room's panel;
  the lamp switches the room's lights, a drag on it dims them. A small sign says whether the room is heating, idle or
  unavailable, and the icon is the area's in Home Assistant. `show` says what the buttons have, from left to right: the
  name follows the icon, or a lamp in front (`[light, heating]`). A room without lights always has its icon. `cover` opens
  and closes the room's blinds (never an awning or a garage door). `alerts` shows what the room's label warns of: a sign for
  a leak, smoke or a window open in the rain, and a dot in its colour for each of the room's `values` that is out of its
  range (`thresholds`), so that you see it on another floor, too, or with the labels hidden.

  ```yaml
  - position: below
    items: [{ rooms: all, exclude: [garden_2, driveway] }]   # every room but these; just `rooms` for all of them
  - position: below
    style: tiles
    items:
      - rooms: [kitchen, living, first/bath]   # only these, in this order (or: all)
        show: [light, temperature]             # of icon, alerts, heating, temperature, cover, light (default: icon, heating, light)
      - { room: hall, name: Entrance, icon: mdi:door }   # one room, named as you like
      - { name: Clean, icon: mdi:robot-vacuum, tap_action: { action: perform-action, perform_action: script.clean } }
  ```

Other options are what the card starts with: `look: night` with `looks` starts at night, `roof: hide` with a `roof`
button without the roof. A mode or a look chosen on the card lasts until the page reloads, or until `idle_return`
goes back to the start view; with `remember: true`, each device keeps the last one. (Layers, roof and labels are
always kept on the device.)

### Buttons on a tile

`buttons` on an item of `controls:` says which buttons are on its tile, in a row below the name (with `style: badges`, small
ones at its end):

```yaml
controls:
  - position: below
    style: tiles
    items:
      - name: Music                            # two buttons for two songs; the name does nothing here
        icon: mdi:speaker
        buttons:
          - { name: Song A, icon: mdi:guitar-electric, tap_action: { action: perform-action, perform_action: script.song_a } }
          - { name: Song B, icon: mdi:piano, tap_action: { action: perform-action, perform_action: script.song_b } }
      - rooms: [living, kitchen]
        show: [icon, temperature]              # to read
        buttons: [heating, cover, light]       # to switch
```

- Buttons of your own and entities, as in `items`: with an `icon` only that shows, else the name. An entity that is a light is a slider.
- For rooms also `heating` (what it is set to; a tap opens the thermostat, or the room if it has several), `cover` and
  `light`, where the room has them.
- With `buttons`, a room's `show` is only what there is to read: `light` and `cover` there are small signs (on or off, open or
  closed) that switch nothing. Without `show`: the icon, and the heating unless it is a button. `buttons: []`: none.

## Signal map

`heatmap: signal` colours the floors by how well devices are received: green, yellow, orange (weak), red
(hardly), round each device where it stands (`heatmap_style: rooms` for one colour per room). Weak
devices and those that don't answer are marked by name (those without a place on the plan counted in their
room), and a button below the house opens the list of
all devices, the weakest first. Offer it to viewers with `layers: [heatmap]`.

`signal: zigbee` (or `wifi`, `zwave`, `thread`) makes it a map of one radio; viewers pick one in the list or the
layers.

The readings are the devices' own signal sensors in Home Assistant: signal strength (RSSI, in dBm),
Zigbee link quality, or a signal in percent. **Many integrations add these switched off**: open
*Settings → Devices & services → Entities*, filter for disabled ones, search for the names below and switch
on those you want. The list tells admins how many are waiting.

| | What to switch on |
|---|---|
| **Wi-Fi** | each device's *Signal strength* / *RSSI* (Shelly, ESPHome, Matter over Wi-Fi…) |
| **Zigbee** | *Linkquality* (Zigbee2MQTT) or *LQI* (ZHA) |
| **Z-Wave** | *Signal strength* of each device |
| **Thread** | *Thread routing role* (Matter): Home Assistant gets no signal from Thread devices, so this map shows the routers of the mesh, the devices that use them and those that lost it |

Bluetooth, mobile networks and the noise on Z-Wave channels are left out: their dBm mean something else.

What routers add, by their integrations in Home Assistant:

| | Signal of each device | Which access point |
|---|---|---|
| **UniFi Network** | no: it comes from the devices themselves | yes, with the band (2.4, 5, 6 GHz) |
| **FRITZ!Box Tools** | in recent versions of Home Assistant, switched off at first | yes |
| **Netgear** | in percent, switched off at first | – |
| **MikroTik** | yes | – |

UniFi tells the access point in its device trackers, which are switched off at first too: switch on those of the
devices you care about. Place a *Wi-Fi router* or *Access point* from the library and link it to any entity of yours: it
shows how many devices are on it (all of them with UniFi's *Clients* sensor switched on, else those whose trackers
are) and says when it is gone.

## What needs doing, on the plan

Homeslice keeps no lists of its own: it shows **Home Assistant's** to-do items and calendar
events on the plan, where they belong. Pick the lists with `todo:` and `calendar:` (or in
the card editor). An item belongs where its words name a place: a linked entity
(`sensor.washer_state`), a piece's or door's house-book name ("Main water shutoff") or a
room ("living room"); items that name no place stay off the plan. The piece, door or room
gets a note (red when the item is overdue or due today); a tap shows what is to do, on
top of the house-book entry or the room's panel, and **Done** completes the item in Home
Assistant. Everything else is Home Assistant's: who adds items (the app, an assistant,
automations), reminders, notifications.

Some automations to start from:

```yaml
# the washer is done: an item on it until someone empties it
triggers: [{ trigger: state, entity_id: sensor.washer_state, to: finished }]
actions:
  - action: todo.add_item
    target: { entity_id: todo.chores }
    data: { item: Empty the washer, description: sensor.washer_state }
```

```yaml
# the robot's bin is full (its dock reports it): an item on the robot
triggers: [{ trigger: state, entity_id: binary_sensor.robo_bin_full, to: "on" }]
actions:
  - action: todo.add_item
    target: { entity_id: todo.chores }
    data: { item: Empty the robot's bin, description: vacuum.robo }
```

```yaml
# a plant needs water; watered, the item goes again
triggers:
  - { trigger: numeric_state, entity_id: sensor.ficus_moisture, below: 20, id: dry }
  - { trigger: numeric_state, entity_id: sensor.ficus_moisture, above: 30, id: watered }
actions:
  - choose:
      - conditions: [{ condition: trigger, id: dry }]
        sequence: [{ action: todo.add_item, target: { entity_id: todo.chores }, data: { item: Water the ficus, description: sensor.ficus_moisture } }]
      - conditions: [{ condition: trigger, id: watered }]
        sequence: [{ action: todo.remove_item, target: { entity_id: todo.chores }, data: { item: Water the ficus } }]
```

```yaml
# a week before a calendar event: a message to phones
triggers: [{ trigger: calendar, event: start, entity_id: calendar.house, offset: "-7:00:00:00" }]
actions:
  - action: notify.mobile_app_phone
    data: { title: "Next week", message: "{{ trigger.calendar_event.summary }}" }
```

A house-book task that comes round (`every: "11-01"`) is best a repeating event in a
calendar, e.g. Local Calendar: "Winterize: close the main water shutoff", every year on 1
November. Named like that, it shows on the shutoff valve on the day, and the automation
above reminds everyone a week before.

## Snow

Choose the sensor in the Homeslice panel under *House settings*, then switch on *Snow lying on the house and
garden* in the card's settings (`snow_depth: true`; or name a sensor there: `snow_depth: sensor.…`). The card lays that much snow on the house: a thin veil under a
dusting, white roofs and garden from about 15 cm, and deeper a layer that buries what is
lower (up to a metre). Any sensor reporting the depth works (cm, mm, m or in, by its unit):
a ski resort's integration, a gauge in the garden.

No sensor yet? [Open-Meteo](https://open-meteo.com) gives the snow depth at your home for
free, without an account. Add this to `configuration.yaml` and restart Home Assistant; it
uses your home's location from Home Assistant and asks every half hour:

```yaml
rest:
  - resource_template: >-
      https://api.open-meteo.com/v1/forecast?latitude={{ state_attr('zone.home', 'latitude') }}&longitude={{ state_attr('zone.home', 'longitude') }}&current=snow_depth
    scan_interval: 1800
    sensor:
      - name: Snow depth
        unique_id: open_meteo_snow_depth
        value_template: "{{ (value_json.current.snow_depth * 100) | round(0) }}"
        unit_of_measurement: cm
        device_class: distance
        state_class: measurement
```

Then pick *Snow depth* in the house's settings and switch it on in the card's.

## Energy

With `energy: true` (or `energy` in `layers:`) the card shows solar, battery, grid and
devices with animated power flows and their readings. Where they sit is part of the house:
place them in the editor (Energy tool, `E`) or list them under `energy:` in the
[house file](yaml.md#energy). Sensors default to Home Assistant's energy settings; any item
can show more readings in its callout (a heat pump's COP, hot water…).

## Show a room on request

The action `homeslice.show` (area, floor or entity, by id or name; optional `seconds`)
makes open cards fly there for a while, close to the room, then back, e.g. from an automation (the doorbell rings: show
the front door) or by voice. The floor's button or a double tap shows all of its floor. With `mode` (`3d`, `tilted`, `plan`, `side`) and `look` (`day`, `night`,
`auto`, `white`, `blueprint`) they show the house that way meanwhile, at the place or, without one, where they are:

```yaml
action: homeslice.show
data: { area: kitchen, mode: plan, look: night, seconds: 60 }
```

`panel: true` opens the room's panel there too, with its camera and controls, and closes it when the time is up:

```yaml
triggers: [{ trigger: state, entity_id: binary_sensor.doorbell, to: "on" }]
actions:
  - action: homeslice.show
    data: { area: hall, panel: true, seconds: 60 }
```

`isolate: true` shows only the room there: the camera flies to it, then the rest of the house fades away, with the walls
towards you low as on a card of one room. In a narrow house nothing stands before a small room any more. A
[room in several parts](editor.md) shows all of them, a staircase over its floors. Another floor's button, a double tap or the × beside
the room's name brings the house back, else it comes back when the time is up:

```yaml
action: homeslice.show
data: { area: bathroom, isolate: true, seconds: 60 }
```

Without an automation, a long press or right click on a room does the same until the house is brought back, by default
(`room_hold`; `room_tap` for a tap). On a linked piece of furniture or a lamp they open its details, as ever.

`popup: cameras` opens that one of the card's [popups](#popups-of-your-own) instead, with or without a place; a card that
has none of that name leaves it out.

`homeslice.home` brings every open card back to its start view at once: panels closed, the card's own mode and look
(or the ones it remembers), e.g. when the alarm is over.

To reach one card only, give it a name (`name: hall_tablet`; *Wall tablet → Name for actions* in its editor) and say it
in the action. `homeslice.show`, `homeslice.home` and `homeslice.announce` take it, also a list of names:

```yaml
action: homeslice.show
data: { area: hall, panel: true, card: hall_tablet }
```

It is the card that has the name, not the device: a tablet and a phone with the same dashboard open both follow.


For Assist, import the blueprint
[`show_by_voice.yaml`](../blueprints/automation/homeslice/show_by_voice.yaml) ("Show the
kitchen", "Zeig die Küche"):

[![Import the blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fheadtr1ck%2Fhomeslice%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fhomeslice%2Fshow_by_voice.yaml)

## Actions in other cards

Any card on the same dashboard page can open a room or change what the house shows, with Home Assistant's
`fire-dom-event`. It stays on the screen that was tapped (`homeslice.show` reaches every open card, or those you name). Tiles for the rooms, for
example, as cards of their own below the house:

```yaml
type: area
area: kitchen
display_type: compact
features:
  - { type: area-controls, controls: [light] }
tap_action:
  action: fire-dom-event
  homeslice: { room: kitchen }     # the room's panel, as a tap on its label
```

A card on the house (`overlays:`) or in a room's panel steers that house only; one elsewhere on the page, every house there.

`homeslice:` takes what a button of your own in `controls:` does: `room` (its id, `ground/kitchen` where two floors use
one id, or its area), `popup` (a name from `popups:`, or what it shows), or any of `level` (`overview`: the whole house), `mode`, `look`, `energy`, `heating` and `heatmap`, together:
`{ level: first, look: blueprint }`. These stay until something else is chosen, the page reloads or `idle_return` goes back
to the start view; `remember` doesn't keep them. With `room_panel: false` no panel opens.

`{ room: kitchen, isolate: true }` shows only that room instead of opening its panel, until the house is brought back (see
[Show a room on request](#show-a-room-on-request)); the same tap again does that, too.

`{ do: home }` goes back to the start view, `{ do: search }` opens the search in the house book (also with
`search: false`, without its own button). Lights, blinds and everything else in Home Assistant are switched by its own actions.

## Announce something

`homeslice.announce` shows a message on every open card, at a room if you name one, and
speaks it on that room's speakers (text-to-speech; or the `media_player`s you list):

```yaml
action: homeslice.announce
data:
  message: Dinner is ready
  area: kitchen        # optional: without it every card shows it where it is, nobody speaks
```
