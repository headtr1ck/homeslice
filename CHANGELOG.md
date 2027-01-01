# Changelog

What changes for users, newest first. The next release's notes start from *Unreleased*;
each version's notes are also its [GitHub release](https://github.com/headtr1ck/homeslice/releases).

## Unreleased

## [0.8.6](https://github.com/headtr1ck/homeslice/releases/tag/v0.8.6) – 2027-01-01

The house turns the way you drag it.

**What needs your attention:**

- **Dragging sideways now turns the house along with your hand**, with the mouse and with a finger, on cards and in the editor's 3D
  preview; it went the other way. If you'd rather have it as before, set *Turn against the drag* under *Controls and buttons* in the
  card's editor: for the mouse, by touch, or both (`reverse_drag: mouse`, `touch` or `both`). It replaces `reverse_touch`, which you
  can remove: a finger turns the house that way anyway ([#182](https://github.com/headtr1ck/homeslice/issues/182)).

## [0.8.5](https://github.com/headtr1ck/homeslice/releases/tag/v0.8.5) – 2026-12-31

A small one: showing only one room no longer flashes.

**What's new:**

- **No more flash when only one room is shown:** the room stays while the house around it fades away or comes back, also from one room
  to another ([#180](https://github.com/headtr1ck/homeslice/issues/180)).

## [0.8.4](https://github.com/headtr1ck/homeslice/releases/tag/v0.8.4) – 2026-12-30

Rooms get closer: show a single one without the rest of the house around it, choose what a click and a long press on a room do, and
merge rooms that are really one, like a garden in two pieces or a staircase over several floors. Walls are drawn without the fine lines
where their parts met.

**What needs your attention:**

- **A right click or long press on a room now does something:** it shows only that room, and the same again brings the house back. If
  you'd rather have it as before, set *Long press or right click on a room* to *Nothing* in the card's editor (`room_hold: none`).
  Cards with `room_panel: false` are left as they are.
- **A right click on a button of your own** with a `hold_action` now runs it, as a long press does.

**What's new:**

- **Only one room.** Right click or long press on a room (its name, its floor, its button): the camera goes to it and the rest of the
  house fades away, so nothing stands before a small room. A floor's button, a double tap or the × beside its name brings the house back,
  too. In automations: `homeslice.show` with `isolate: true`; in a tap of another card: `homeslice: { room: kitchen, isolate: true }`
  ([#162](https://github.com/headtr1ck/homeslice/issues/162)).
- **What a tap and a long press on a room do is up to you**, in the card's editor: open its panel, go close to it with the house round
  it, show only the room, or nothing (`room_tap`, `room_hold`). On a linked piece or a lamp a long press opens its details, as before.
- **Merge rooms in the editor**, touching or not, also over floors: select the smaller part, *Merge into…*, and click the main room. On
  cards they are one room, with one name, one button and one popup for everything in it. Parts standing apart, a front and a back yard,
  each say the name (tiny ones don't). Each part keeps its shape, floor and furniture, and can become a room of its own again. In YAML:
  `part_of: garden`. This replaces *Same room as …*, which only gave a room the other's area; rooms that share an area stay as they are.
- **Walls without fine lines** beside, above and below doors and windows, at the height near walls are cut, and in corners (under a
  sloping roof a few can remain).

## [0.8.3](https://github.com/headtr1ck/homeslice/releases/tag/v0.8.3) – 2026-12-30

Doors and windows get their turn: over 60 new ones, with designs, colours and tops to choose, and shutters beside the windows.
Light tiles hang on the wall as they do in your home and glow with their lamp, there is more for kitchen, office, garage and
pool, and the download is about half the size.

**What needs your attention:**

- **A sliding door in an inner wall may change sides.** Glass sliding doors and entrance doors with a side panel now follow
  their left or right (`hinge`), which only hinged doors did before. Those in outside walls stay as they are unless they say
  `hinge: right`; if one in an inner wall opens to the wrong side, turn it round in the editor.

**What's new:**

- **Over 60 new doors and windows** in the library: flush, slatted and pivot doors, long bar handles, steel-look and reeded glass,
  folding, barn, Dutch and three-panel sliding doors, panelled, mid-century, cottage and French ones, a front door under its
  fanlight, shoji, fusuma and lattices, a studded gate; panorama, ribbon, sash, arched, round and leaded windows, glazing bars and
  folding shutters; a moon gate and five garage doors.
- **Make a door or window your own:** its design (each shown on that very door), colour, a round top, fanlight or pane above, and
  shutters beside a window. All of them open with their contact sensor: folding doors fold, barn doors roll along their rail, sashes
  slide up.
- **Left or right for sliding doors too**, and for an entrance door's side panel; before, only hinged ones had the choice.
- Arched openings are smoothly round. A door or window put on other floors as well keeps its kind, hinges, lock and inside blind.
- **Light tiles, laid out like yours.** Triangles, hexagons, squares or lines on the wall: tap them on and off in the editor
  until they look as they hang at home. Linked to their lamp, they glow in its colour and brightness and shine on the wall round
  them; at night an accent, not a room lamp. So does the new neon sign: a heart, lightning, a star, a cactus, or a text of your own.
- **A classic camper bus**, with its roof closed, popped up or carrying surfboards.
- **Washing machine and dryer in the kitchen**: two new fronts for the base unit, and a cabinet round a washing machine, up to
  over your head or with a basin on top.
- **More for the home:** a media wall, a woven basket (blankets, cushions, firewood, toys), an island hood, a kitchenette, a high
  chair, a meeting table, a whiteboard on wheels, a docking station, a small-parts cabinet, a charging rack for cordless tools, an
  e-bike charger, wheel stops, and a pool's pump, sand filter and dosing unit. New looks: an upright freezer and a drinks fridge,
  a window seat, a shelf with books facing forward, a reading corner with a canopy.
- **A download of about half the size.** The furniture library's pictures take 8 MB instead of 18, and those on the plan and of
  a piece's looks are sharper.

## [0.8.2](https://github.com/headtr1ck/homeslice/releases/tag/v0.8.2) – 2026-12-29

Much more to furnish with: over 125 new pieces, more looks for the ones you know, six more woods, and any texture on your
furniture, from Poly Haven or a photo of your own. The library is tidier, and asking for a room brings the camera to it.

**What needs your attention:**

- **"Show the kitchen" goes to the kitchen.** `homeslice.show` with an area or an entity (an automation, Assist), an
  announcement for a room and the card's `follow` now move the camera close to the room, not only to its floor, and back when
  the time is up. The floor's button or a double tap shows all of the floor
  ([#162](https://github.com/headtr1ck/homeslice/issues/162)). This changes what automations you already have show; for all of
  a floor, give the action a `floor`.
- **Finishes you already use look a little different.** Boards, bricks and marble veins lie differently than before, because
  their patterns now repeat without a seam, and white marble no longer has a thin line every two metres.

**What's new:**

- **More than 125 new furniture pieces.** Among them a U-shaped sofa, a corner wardrobe, a bentwood armchair, open wooden
  shelving, toy shelves, a ball pit, a blender and other kitchen machines, houseplants (bonsai, orchid, weeping fig…), a living
  wall, light panels, a server rack, an electricity meter, a radiator thermostat, an infrared heating panel, tanks, workshop
  machines (drill press, table saw, compressor…), training gear, homes for small animals, a play tower, a balcony solar panel, a
  saloon, a motor scooter and a boat on its trailer.
- **More looks for almost 40 pieces you know**, each with its picture and size: the sofa as a Chesterfield, the bicycle as an
  e-bike, a cargo bike or a child's, the van as a panel van or a camper, the sports car open, two, three or an ultrawide
  monitor, the pergola with louvres, the 3D printer enclosed, four switches in a frame. Your pieces look as before.
- **One shower, not six.** Pieces that differed only in shape are one piece with several looks: showers, bathtubs, toilets,
  bidets, basins, letterboxes, chests of drawers, radiators, wall air conditioners, built-in speakers, robot docks and mowers,
  wall mirrors, rugs, pools, fences and garden paths. Those in your house stay as they are and show as a look of the new piece.
- **A small icon in the library** marks the pieces with options, to choose once they are placed, and the long groups are split:
  seating, things for the worktop, large and small houseplants, ceiling and table lamps, laundry, workshop, technical room, sport,
  games and music, fences and paths, pools and play.
- **Shelves, wardrobes, desks and more in the sizes shops sell them**, one tap each, and the library finds them by the names
  many know them by ("Billy", "Kallax", "Pax", "Poäng"…). It also finds a piece by its looks ("cargo bike").
- **More woods and stones.** Every piece that came in oak or walnut also comes in birch, pine, beech, cherry, teak and dark oak,
  each with its own grain; worktops in granite and black marble, too. New for floors: pine boards, dark and whitewashed oak, teak,
  bamboo, cork, granite and black marble; for walls: pine panelling, birch and dark oak veneer, cork and natural stone. The dots
  to pick a finish show the grain.
- **Floors, walls and roofs repeat without a seam.** Where a pattern repeated, every metre or two, marble veins, terrazzo
  chips and boards were cut off; now they run on.
- **Any texture on your furniture.** The dashed "+" beside a piece's finishes opens Poly Haven's photo textures (wood, fabric,
  leather, stone…) and pictures of your own: photograph your rug, your sofa's fabric or your worktop, upload it and say how wide
  the picture is in reality. If its edges don't meet, it is mirrored, so no seam shows. Floors, walls and roofs take your own
  pictures, too. They are kept like the house book's photos: without metadata, only for who is logged in, and in backups.
- **Looks offer the finishes they come in**: a boardwalk woods, gravel and paving stone colours, a steel beam no oak.
- **The name of a finish** now stands above its dots in the editor, and changes to the one under the mouse.

## [0.8.1](https://github.com/headtr1ck/homeslice/releases/tag/v0.8.1) – 2026-12-29

Closes gaps in who can see private entries and photos of the house book, so please update soon. Large uploads and backups no
longer hold up Home Assistant, and a card can show a single floor.

**What needs your attention:**

- **Private entries were in the diagnostics file.** Until now it (*Download diagnostics* on the integration's page) had the
  house-book entries and notes marked `private: true`, too, such as an alarm code. Now it leaves them out. If you shared such
  a file, e.g. in an issue, delete it there and change the codes in it.
- **Photos could be opened without logging in.** Anyone who had the full address of a photo in the house book or a picture
  frame could open it, also one of a `private` entry. The addresses couldn't be guessed, but could be passed on. Now only
  someone logged in to Home Assistant gets them, a private entry's only administrators, and the addresses the card uses run
  out after an hour. Old addresses (`/homeslice_assets/photos/…`) no longer work, for example in other cards.
- **Only administrators can run `homeslice.import_files`**, as it can replace houses. Automations still can.

**What's new:**

- **A card for one floor:** `rooms: [ground]` shows only that floor, without buttons for the others, and rooms you add to it
  later appear by themselves. In the card's editor: *Rooms and labels → Only this floor*. If a room has the floor's name, the
  name still means the room; `ground/*` is always the floor.
- **Large files no longer hold up Home Assistant.** While you made or restored a backup, uploaded a model or a photo, or added
  a model from Sketchfab, all of Home Assistant could stand still for a moment. That work runs in the background now.

## [0.8.0](https://github.com/headtr1ck/homeslice/releases/tag/v0.8.0) – 2026-12-28

Large tiles for a wall tablet, and popups you put together by hand. The buttons on the card can be tiles in an even grid,
with a room's temperature and warnings to read and its lights, blinds and heating to switch, or with any buttons of your own.
The card's editor makes rooms' panels and popups without YAML: pick the cards and drag them into place. Other cards on the
dashboard can open rooms on the house, and automations can reach one card alone.

**What needs your attention:** popups look different after the update.

- Several cards in a room's panel or a popup have your theme's borders and round corners and stand on the dashboard's
  background; a single card has no border. That is now the same on every view. Before, cards had no borders on a view of one
  card (*Panel*, as on many wall tablets) and blended into each other. For the background as it was, set
  `homeslice-popup-background: var(--card-background-color)` in your theme
  ([#145](https://github.com/headtr1ck/homeslice/issues/145)).
- On such a view, cards on the house (`overlays:`) have their borders and corners again, too.

**What's new:**

- **Buttons as tiles:** `style: tiles` on a group in `controls:` (*Style* in the card's editor) makes its buttons large, for
  fingers on a wall tablet: the icon, the name, the temperature or an entity's state and whether the room is heating in
  one row, and below it wide buttons for the blinds and the lights, which you dim by dragging sideways.
  Without it, buttons stay as they are ([#148](https://github.com/headtr1ck/homeslice/issues/148)).
- **Buttons in a grid:** `layout: grid` (*Shown as* in the card's editor) gives the buttons of a group one width, below the
  house over the whole card, with the rooms of all floors in the same columns; `columns` says how many at most. For badges
  and tiles ([#148](https://github.com/headtr1ck/homeslice/issues/148)).
- **Your own buttons on a tile:** `buttons` says what is in the row below the name: two songs on one *Music* tile, any action
  or entity, and for rooms `heating` (a tap opens the thermostat), `cover` and `light`. `show` is then only what there is to
  read, a light as a sign that switches nothing, too. The card's editor has the rooms' ones as *Buttons below*.
- **Popups in the card's editor:** a *Popups* section changes what a room's panel shows and makes popups of your own, without
  YAML. Pick and edit their cards in Home Assistant's own editor, and place them right in the preview: drag a card to move
  it, its right edge to make it wider, tap it to edit it. *Controls and buttons* then offers a button for each popup of your
  own ([#149](https://github.com/headtr1ck/homeslice/issues/149)).
- **Warnings on the room buttons:** `alerts` in `show` puts on them what the room's label warns of: a leak, smoke or a window
  open in the rain, and a dot for a reading out of its range, such as too much CO₂. You see it on another floor, too, or
  with the labels hidden ([#146](https://github.com/headtr1ck/homeslice/issues/146)).
- **Blinds on the room buttons:** `cover` in `show` opens and closes a room's blinds, on badges and tiles.
- **Leave rooms out of the room buttons:** `exclude: [garden_2, driveway]` beside `rooms: all`, or *Which rooms* in the card's
  editor. Rooms you add to the house later still get their button ([#147](https://github.com/headtr1ck/homeslice/issues/147)).
- **Cards beside the house can steer it:** `fire-dom-event` with `homeslice: { room: kitchen }` now works from any card on the
  same dashboard page, not only from those on the house (`overlays:`): a tap on one of Home Assistant's area cards opens the
  room's panel, on the screen that was tapped.
- **Actions for one card:** give a card a name (`name: hall_tablet`; *Wall tablet → Name for actions* in its editor), and
  `homeslice.show`, `homeslice.home` and `homeslice.announce` with `card: hall_tablet` reach that card only: the doorbell
  shows the hall on the tablet by the door, and not on every phone. Without `card`, every open card follows, as before.
- `homeslice.announce` takes a single `media_player` that isn't written as a list, too.
- Text fields in the card's editor, such as the hours of *Dim at night*, are no longer white on dark themes.

## [0.7.3](https://github.com/headtr1ck/homeslice/releases/tag/v0.7.3) – 2026-12-28

A tidier card that leaves the house more room: modes and looks are compact bars, controls and room buttons share lines
where they fit, and room buttons start with their area's icon. You can choose which walls are cut away, and turn a plan
differently for one floor and for all of them. The house names its weather and snow sensor once for every card, and the
settings of the card and the house editor share one clear style.

**What needs your attention:** some cards look different after the update.

- Modes and looks in `controls:` are a bar each, and groups in one corner stand beside each other where they fit.
  `joined: false` and `own_line: true` on a group bring the old look back.
- Room buttons have their area's icon, and the lamp is at the end. `show: [light, heating]` brings the old look back. A list
  you wrote in `show` is now followed in its order.
- Where a card lets you switch the energy overlay, watts and kilowatt hours above pieces show only while it is on.
- In the house editor, a placed piece keeps its type: delete it and place another to change it.

**What's new:**

- **Compact controls:** view modes and looks are a bar each, with the one chosen filled in, and groups in the same corner
  stand beside each other where they fit. To have them as before, set `joined: false` and `own_line: true` on a group
  (*Joined in one bar* and *On a line of its own* in the card's editor); `joined: true` makes a bar of the floors too
  ([#137](https://github.com/headtr1ck/homeslice/issues/137)).
- **Icons on the room buttons:** each starts with its area's icon and name, and the lamp stands at the end. `show` says what
  they have and in which order; `show: [light, heating]` is how they were, the lamp in front and no icon
  ([#136](https://github.com/headtr1ck/homeslice/issues/136)).
- **Room buttons below the house take less height:** floors stand beside each other where they fit, instead of a line each,
  and the house gets the room. On phones they stay as they are ([#135](https://github.com/headtr1ck/homeslice/issues/135)).
- **Which walls are cut away:** `cut_walls` in `view:` (*Walls* in the card's editor): `front` as before, `none` leaves
  every wall standing, `all` cuts them all down, inner walls too, at any angle.
- **Turn one floor and all floors differently:** `plan_turn: { one: 90, all: 0 }` lays a long house flat while one floor
  shows, and stands it upright where all floors are side by side; in the card's editor, *Turn all floors*
  ([#128](https://github.com/headtr1ck/homeslice/issues/128)).
- **Weather and snow sensor belong to the house:** choose them once in the Homeslice panel (*House settings*), and each
  card only switches them on or off (`weather: true`, `snow_depth: true`). Without one the card's switch is greyed out
  and says where to choose it. Cards that name an entity themselves stay as they are.
- **Power readings go with the energy overlay:** where a card lets you switch the overlay (`layers: [energy]`, or a button
  of your own), the watts and kilowatt hours above pieces show only while it is on. Other readings, and cards without
  that switch, stay as they are ([#134](https://github.com/headtr1ck/homeslice/issues/134)).
- **Gardens and driveways stay on the card:** moving out from under the buttons (new in 0.7.2) could push a floor's
  outdoor areas over the edge. They now count too: the house moves or shrinks a little so that they fit as well
  ([#127](https://github.com/headtr1ck/homeslice/issues/127)).
- `show_outdoor: false` leaves out what stands in the garden too (trees, cars, benches), not only its ground. What hangs
  on a wall outside, and cameras, stay.
- All floors side by side: a garden or driveway beside a floor no longer lies under the next floor.
- **Settings in one style:** what is on or off is a switch at the end of its line, what you pick several of are chips, in
  the card's editor and in the house editor. *Hide the icons of* there is now *Show the icons of*: marked is what shows
  (`hide:` in YAML stays as it is). Sliders show their value at the end. Every setting of
  the card is in a section now, with *View* first.
- **Simpler settings for a placed piece:** a tree's height is one field (typing it makes the crown grow along, as the
  buttons did), and a piece's type can't be changed any more: delete it and place another. The pictures of trees, bushes
  and hedges stand on the theme's background, brighter on a dark one.
- **Icons and names in the middle of their buttons:** on the floor buttons they are centred, across too, and no font moves
  them up any more; the same for the texts of the controls
  ([#138](https://github.com/headtr1ck/homeslice/pull/138)).

## [0.7.2](https://github.com/headtr1ck/homeslice/releases/tag/v0.7.2) – 2026-12-27

Arrange the card's buttons as you like: in groups, in any corner or below the house, with view modes, looks, rooms and
buttons of your own. Those can open popups with any of Home Assistant's cards, and other cards and automations can
steer the house too. The house moves out from under the buttons by itself, and a floor plan can be turned to fill a
wide screen.

**What needs your attention:** where buttons covered part of the house, it now stands a little to the side or is a little
smaller; `offset: 0` in `view:` puts it back in the middle. Cards in `popups:` that bring `grid_options` from a dashboard
now get that width.

- **Short names on the floor buttons:** `display_name` on a floor (*Name on cards* in the editor) shows "G" or "2"
  instead of "Ground Floor", on every card; the full name stays in the tooltip, for screen readers and in lists.
  On the house itself (`display_name: All`, in the *House settings*) it does the same for the "All floors" button
  ([#110](https://github.com/headtr1ck/homeslice/issues/110)).
- **Icons as names:** `display_name` can be an icon (`mdi:home-floor-g`, `mdi:shower`), on floor buttons, on the button
  for the whole house and on rooms' labels. The editor draws it in the field while you type.
- **Narrower floor buttons:** they are as wide as the longest name needs, all the same, and leave more room for the house.
- **Turn the floor plan:** `plan_turn: 90` (*Turn the plan* in the card's editor) turns the plan by quarter turns, one
  floor or all side by side, so a long house fills a wide screen. Texts stay upright, and the 3D house keeps its
  angle ([#113](https://github.com/headtr1ck/homeslice/issues/113)).
- **Nothing hides under the buttons:** where the floor buttons, the controls, the clock, the weather or a card on the house
  would cover it, the house moves aside, and gets a little smaller where that isn't enough. By itself, on every
  card, for the floor shown and the size of the screen. Where you'd rather place it yourself: `offset: [10, -5]` in `view:`,
  in per cent of the card (*Place on the card* in the card's editor), or `offset: 0` for the middle, as before ([#109](https://github.com/headtr1ck/homeslice/issues/109)).
- **The card's buttons where and how you like them:** `controls:` puts them in groups, each in a corner or below the
  house, as a row, a column or a dropdown: the floors, *Everything off*, the layers, the roof… and your own entities, mixed as you like
  (*Controls and buttons → Arrange the controls yourself* in the card's editor). Without it, nothing changes.
- **Switch the view on the dashboard:** with `modes` and `looks` in `controls:`, viewers choose 3D, tilted or plan, and
  day, night, auto, white or blueprint. Buttons of your own set a floor and more at once, such as "Blueprint upstairs".
  The card starts as its settings say; with `remember: true`, each device keeps the last choice ([#108](https://github.com/headtr1ck/homeslice/issues/108)).
- **A button per room:** `rooms` in `controls:`, for example below the house with a line per floor. The name opens the
  room's panel, the lamp in front of it switches and dims the room's lights, a small sign says whether it is heating
  ([#112](https://github.com/headtr1ck/homeslice/issues/112)). Next to them, buttons with a name, an icon and any action.
- **Other cards can steer the house:** a button on the card (`overlays:`) opens a room's panel or changes the floor,
  the view and the look of that card, with `fire-dom-event` and `homeslice: { room: kitchen }`,
  or opens the search or the start view
  ([#114](https://github.com/headtr1ck/homeslice/issues/114)).
- **`homeslice.show` in a view and a look:** automations can show the house as a plan or at night for a while (`mode`,
  `look`), at a place or where each card is. With `panel: true` the room's panel opens too: the doorbell rings, and the
  wall tablet shows the hall with its camera. `homeslice.home` brings every card back to its start view.
- **Popups of your own:** a button in `controls:` with `popup:` opens any of Home Assistant's cards, such as the TV and the
  speakers, or all cameras. Other cards on the house, a linked piece and automations (`homeslice.show` with `popup: cameras`)
  open those with a name in `popups:`.
- **Rooms' panels in columns of your choice:** in `popups:`, `width` and `columns` set how wide a panel and how many columns
  there are at most, and `temperature: false` leaves the temperature out of the header. A card's `grid_options`, as in Home
  Assistant's sections, let it go over several columns or the whole row. On a phone the cards stay below each other
  ([#115](https://github.com/headtr1ck/homeslice/issues/115)).
- **A summary of the whole house on a focused floor:** `scope: house` on a summary (*Which rooms* in the card's
  editor) keeps its badges for every room while you look at one floor, so the same spot always controls the same
  room. By default a summary still follows the floor shown ([#111](https://github.com/headtr1ck/homeslice/issues/111)).

## [0.7.1](https://github.com/headtr1ck/homeslice/releases/tag/v0.7.1) – 2026-12-26

Give rooms a shorter name on the card, pick the sensors that measure them, and choose what each room's label
shows. The settings are tidier: titles beside their fields, everything about labels in one place. On a touch
screen, one finger can turn the house the other way round.

**What needs your attention:** picking a room's temperature sensor in the editor now changes the house only, no
longer the area's settings in Home Assistant. Sensors chosen there still count.

- **A room's own name on cards:** `display_name` on a room (*Name on cards* in the editor) shows "Bathroom" instead of
  "First Floor Bathroom" on its label. Its panel and the lists keep the full name
  ([#103](https://github.com/headtr1ck/homeslice/issues/103)).
- **Which sensors measure a room:** pick them per room in the editor, for temperature, humidity, CO₂, fine dust, VOC and
  brightness (`temperature: sensor.…` in YAML), or *None in this room* where only the washing machine measures any
  ([#104](https://github.com/headtr1ck/homeslice/issues/104)). By themselves they are the area's, as before.
- **What each room's label shows:** in the card's editor, every room has its switches under *Rooms and labels*: on this
  card or not, its name, and the readings its sensors give. In YAML, `rooms:` takes them too: `garden: { name: false }`,
  `kitchen: { values: [humidity] }`. What every label shows is set above the rooms.
- **Settings in line:** in the editor and the card's settings, titles stand beside their fields, and all fields start on
  the same line. On a phone the title is above its field. Turning and mirroring are icons that show which way.
- **Turn the house the other way round by touch:** `reverse_touch: true` (*Controls and buttons* in the card's
  editor) reverses dragging sideways with one finger. Tilting, two fingers and the mouse stay as they are
  ([#102](https://github.com/headtr1ck/homeslice/issues/102)).

## [0.7.0](https://github.com/headtr1ck/homeslice/releases/tag/v0.7.0) – 2026-12-26

See how well your devices are received: a signal map for Wi-Fi, Zigbee, Z-Wave and Thread colours the
floors, names the weak devices and lists them all. Rooms can lie at their own height, with steps
between them. A card can show a single room, and a new button lists every light and cover in the house.

**What may look different in your house:** while a heatmap shows, the floors are plain grey instead of
wood or tiles.

- **Signal map:** `heatmap: signal` (also in the heatmap layer) colours the floors by how well devices are received,
  names the weak and the silent ones where they stand, and lists them all, the weakest first. For all radios or
  one: a Wi-Fi, Zigbee, Z-Wave or Thread map (Thread devices tell no signal: their mesh shows instead). With UniFi
  and FRITZ!Box it tells the access point each device is on, and an access point placed on the plan shows how many
  it serves and when it is gone. Many integrations add their signal sensors switched off:
  [what to switch on](https://github.com/headtr1ck/homeslice/blob/main/docs/card.md#signal-map).
- **Devices nobody sees:** a room in the editor lists the devices of its area that aren't on the plan yet. Drag one to
  its place, as a smart plug or sensor where that is clear, or as a hidden point: a relay behind a switch isn't drawn
  in the house, but the signal map shows it where it is (`devices` on a room in YAML).
- **Every light and cover in one list:** `menu: true` adds a button that lists them room by room, for the
  floor shown or the whole house, with *All off*, *Open all* and *Close all* and ten seconds to undo.
  Garage doors, gates, motorised windows and awnings are never moved by *all*. New cards have the
  button; a tap on a count of covers opens the list too.
- **A card for one room, or a few:** `rooms: [kitchen]` (in the card's editor: *Rooms on the card*) shows only
  these rooms, with their walls, doors, windows and furniture. Labels, lamp buttons, warnings and
  *Everything off* are about them alone, and an old tablet draws only a fraction of the house
  ([how](https://github.com/headtr1ck/homeslice/blob/main/docs/card.md#a-card-for-one-room)).
- **Rooms on their own floor height:** a sunken living room, a garage a few steps down, a raised study.
  Set *Floor height* on a room in the editor (`floor_level` in YAML). Furniture, doors and windows go
  with it, the step shows between open rooms, in sections, in the side view and when walking.
- **Steps between rooms at different heights:** draw a short stair (`S`) against the edge of the higher room, or
  under a door to it, and it becomes steps up to it; also from the garden up to a terrace door. Their height
  and number follow the floors, and walking through the house goes up and down them
  (`vertical` with `to` the same level in YAML).
- **Heatmaps are easier to read:** while one shows, the floors are plain grey, so wood and tiles no longer mix with its
  colours (a cool bedroom looked brown, not blue).
- Fans, speakers, energy flows and flashing lights keep moving the right way on slow screens, where they could
  seem to stand still or run backwards.
- HACS offers only releases to download, no longer the `main` branch, which comes without the built card.

## [0.6.1](https://github.com/headtr1ck/homeslice/releases/tag/v0.6.1) – 2026-12-25

Trees to measure: a tree's age, trunk, crown width and where its crown starts can each be set on their
own, and branches no longer bend down to the lowest leaves. The house also stays where you turned it
when a setting changes, instead of jumping back to the start view.

**What may look different in your house:** broadleaf trees keep their size and shape, but their
branches and leaves sit differently.

- **Trees to measure:** a tree's age, trunk thickness, crown width and where its crown starts can each
  be set on their own, beside its height: an old, gnarled oak that stayed small, a tall young birch, a
  pine bare up to four metres. Until you set them they follow the height as before. In YAML they are
  options: `age` (0 young – 100 old), `trunk` and `crown_from` (metres), and `crown: fill` for a crown
  exactly as wide as `size`. Palms take `trunk`.
- **Branches grow up and out:** on most broadleaf trees some branches bent down sharply to reach low
  leaves, plain to see in winter. Low leaves now have limbs of their own further down the trunk.
  Broadleaf trees already placed keep their size and shape, but their branches and leaves sit differently.
- Trees, bushes and flower beds follow the date on a card that stays open too (a wall tablet); until now
  they kept the season of the day it was loaded.
- The view stays where you turned it when a layer or the roof is switched, a setting changes or the
  house is edited; it used to jump back to the start view.
- Badges (robots, cars, people, warnings) no longer stay behind for a moment when the view moves to
  another floor or section: like the room names, they come back when it has arrived.

## [0.6.0](https://github.com/headtr1ck/homeslice/releases/tag/v0.6.0) – 2026-12-25

Light behaves like light: lamps stop at walls and fall through open doors, lit rooms stand out by
day, and two sliders set how strong lamps and daylight are. The furniture library was gone through
piece by piece: colours that never showed do now, many pieces have new choices (rug patterns, sheer
curtains, what grows in the raised bed…), and several are drawn anew. The card's editor is tidier.

**What may look different in your house:** curtains and lampshades now show the colour you picked
for them (they were always white or cream), and lamps no longer light the room next door; a door
without a contact counts as closed.

- Rooms with their lights on are easier to tell by day: lamps light them more strongly. Two new
  card options (also in the card's editor) set how strong it is: `lamp_brightness` for the lamps
  and `sun_brightness` for the daylight; a softer daylight (0.7) lets lit rooms stand out most
  ([#86](https://github.com/headtr1ck/homeslice/issues/86)).
- Lamps no longer shine through walls. Their light falls through open doors and glass into the next
  room and stops at a closed door, a shutter or a blind; doors without a contact count as closed, as
  they are drawn. Lamps reach a little further instead. The light a room throws onto the garden at
  night follows its windows and doors the same way.
- What hangs on an outside wall (a TV, an air conditioner, kitchen cupboards) turns see-through, with
  an outline, while the card cuts that wall down to look into the room, instead of floating in the
  air. It can still be tapped.
- A room with a window or door open in the rain, or with a climate hint, no longer has a large dark
  box around its label.
- The furniture library, gone through piece by piece:
  - **Colours that didn't show:** curtains and fabric lampshades come in the colour you picked (they
    were always white or cream), brass shades in brass.
  - **New choices** in the editor: patterns for rugs (stripes, checks, diamonds, arches…), heavy or
    sheer curtains on one side or both, cushions or a throw on sofas, what stands on a desk (two
    monitors, a laptop, nothing), a sink or hob in a kitchen island, angled and slim cooker hoods,
    clock faces, a lounger bean bag, stems for a vase, an antique globe; in the garden what grows in a
    raised bed, a sandbox with a lid or sun roof, closed parasols, a trampoline without its net.
  - **Drawn anew, in more detail:** rugs (their border runs round the whole rug), curtains, the globe,
    the wall clock, bean bags, soundbar and shelf speaker, raised beds, the sandbox, the bird bath,
    split logs, shaggy rugs.
  - **Fixed:** the satellite dish had no dish, palm trunks were lit from the wrong side, hedges with
    small leaves (privet, hornbeam, hawthorn, holly) were see-through, a painting had no canvas.
- The card's editor has its options in groups that open with a tap (light and theme, labels and
  icons, controls and buttons…) instead of one long list.

## [0.5.3](https://github.com/headtr1ck/homeslice/releases/tag/v0.5.3) – 2026-12-23

A small fix: what is already running when the card loads, such as a ceiling fan, now moves from
the start.

- Fans that are already on turn as soon as the card loads, not only after they were switched off
  and on again. The same goes for everything else that moves while it runs: a washer's drum, a
  speaker, a heat pump ([#84](https://github.com/headtr1ck/homeslice/issues/84)).

## [0.5.2](https://github.com/headtr1ck/homeslice/releases/tag/v0.5.2) – 2026-12-12

Doors now open on the same side in the card as in the editor: the card had every single door's
hinge mirrored, and triangle windows their tip. If you flipped a hinge to make the card look
right, flip it back.

- Doors hinge on the same side everywhere: the card's floor plan and the doors that swing open
  in 3D had every single door mirrored against the editor, and triangle windows their tip
  ([#81](https://github.com/headtr1ck/homeslice/issues/81)). The editor was right: if you flipped
  a door's hinge so the card looked right, flip it back.

## [0.5.1](https://github.com/headtr1ck/homeslice/releases/tag/v0.5.1) – 2026-12-12

Security housekeeping: Homeslice now has a security policy, and a few hardening fixes found
by code scanning. Nothing changes in how it looks or works.

- Security issues can be reported privately: on GitHub, *Security* → *Report a vulnerability*
  (see `SECURITY.md`). Only the latest release gets security fixes.
- Hardening: a furniture name that is no piece (such as `constructor`) draws nothing instead
  of stopping the drawing, and entity ids in to-do items are matched exactly as written.

## [0.5.0](https://github.com/headtr1ck/homeslice/releases/tag/v0.5.0) – 2026-12-11

The house comes alive in more ways, and the editor takes on renovations: lights run their
effects, smart locks open the door, gates swing and slide, appliances count down their time left,
and one *Everything off* button (with undo) leaves the house dark. In the editor, keep named
versions of the house and compare the plan with them, bring in an iPhone room scan or an
architect's DXF drawing, put triangle windows in the gables, and download the house for a 3D
printer.

- Named versions of a house: editor → ⚙ → *Versions* keeps the house as it is under a name
  ("Before the renovation"). *Compare* draws that version's rooms dashed over the plan and lists
  what changed since (rooms grown, added or taken away, doors and windows, furniture), *Restore*
  brings it back into the editor to undo or save. Up to 30 per house, kept in backups.
- Triangle windows for gables: *Triangle window (gable)* in the editor's windows, its tip anywhere
  from the left end to the right (`style: triangle`, `tip`).
- The house for a 3D printer: editor → ⚙ → *For a 3D printer (STL, 1:100)* downloads its walls,
  floors, roof and stairs as an STL in millimetres at 1:100, ready for the slicer (no furniture,
  glass or garden).
- CAD drawings come in: a DXF of an architect's plan (*CAD drawing (.dxf)* in ⚙, or on the start
  page) becomes rooms, from its closed shapes or from the areas its wall lines close off, named by
  the texts inside them, grown from the walls' inner faces to their centres, at the drawing's scale.
- iPhone and iPad room scans come in (Apple RoomPlan's USDZ, or its JSON; *iPhone room scan* on the
  start page or in ⚙): the rooms with their doors, windows and openings, and the furniture the
  scan recognised where it stood, squared to the plan.
- The start page's *Restore or import a file* shows what it reads: a tile for each kind of file
  (Homeslice backup, house file, Sweet Home 3D, iPhone room scan, CAD drawing, SVG floor plan,
  another floor-plan card) with what comes in, each picking its own kind; a file dropped on them is read too.
- Lights run their effects on the house: a colour loop or rainbow turns through the colours, a
  breathing or pulsing light breathes, a candle or fire flickers, a strobe flashes (from the
  light's effect in Home Assistant, whatever the make calls it; a steady light for viewers who
  asked their device for less motion).
- Smart locks that can open the door (unlatch it, like a Nuki) offer *Open door* on a long press
  of their sign on the door, with Home Assistant's own "really?" step, and so do room panels. A
  piece linked to a lock (on a gate, a shed) locks and unlocks with a tap like a door's lock.
- Appliances that say when they are done (a timestamp sensor, like Home Connect's remaining
  programme time for Bosch and Siemens) show their time left above the piece, counted down each
  minute, also as one of a piece's `readings` (a washer linked to its plug).
- An *Everything off* button on the card (`all_off`, *Everything off button* in the card's editor):
  the lights, fans and media of the floor shown, or of the whole house, go off in one tap, and for
  ten seconds *Undo* brings each back as it was (its brightness and colour, the fan's speed, the
  music playing). Plugs and other switches stay on unless they are a lamp's.
- Gates open on the house: a garden gate swings open on its hinges and a sliding gate runs back
  along its rail with what it is linked to (a gate drive's cover, as far as it is open; a contact;
  a switch; a lock that opens it).

## [0.4.1](https://github.com/headtr1ck/homeslice/releases/tag/v0.4.1) – 2026-12-11

Gardens get shape and terrain: ponds, pools, flower beds and terraces can take any outline,
rounded if you like, and streams follow a line. A garden can slope and roll: drag its corners'
heights, add hills and hollows, and paths, beds and snow lie along the ground while ponds, pools
and terraces stay level.

- Gardens can have terrain: tick *Terrain* on a garden and drag its corners' heights up or down
  on the plan (two corners lowered make an even slope), add points for hills and hollows (a reach
  keeps a mound local). The ground follows smoothly between them, contour lines show it on the
  plan, everything in the garden stands on it and the house shows its plinth where the ground
  falls away (`ground` on an outdoor room). Paths, beds, gravel, streams and snow lie along the
  slope; ponds, pools and terraces or decks of their own shape stay level, the ground flattened
  under them.

- Ponds, pools, flower beds and paths can take a shape of their own: drag their corners in the
  editor, add more and round them (`area` and `smooth` in the house format) for a kidney-shaped
  pond or pool, a curved bed or an L-shaped terrace. Every pool can (in-ground, frame,
  steel-wall, quick-up, paddling). A pond's edge is stones, a stone coping or reeds. A path of its
  own shape is a terrace with its slabs cut along the edge, a deck, crazy paving, or the new
  gravel.
- Streams follow a line like paths do: a brook, a rocky stream with white water, a canal between
  stone walls, or a dry creek bed (*Water* in the editor's library, `modern:stream`).
- Ponds and pools are a type of their own now, *Water* (`type: water`). Houses with a pond or
  pool of `type: item` keep working; drawing its own shape makes it water.

## [0.4.0](https://github.com/headtr1ck/homeslice/releases/tag/v0.4.0) – 2026-12-10

Sections that show whole rooms, a garden that grows: a section now shows the rooms its line
passes through, whole and seen from the front, also flat on the floor plan. Trees, bushes and
hedges are grown per species from single leaves and real branches, and hedges, fences, paths
and LED strips can follow a line, rounded if you like. The card gets controls you can move to
any corner, room labels you can hide, an *All floors* button on the floor plan, and Simplified
Chinese.

- Hedges, fences and paths can follow a line instead of standing straight: their points dragged in
  the editor, corners added, and rounded into curves if you like (`line` and `smooth` in the
  house format). A path along a line plants a hedge beside it and runs an LED strip along its
  edge in one click; LED strip lights can follow a line of their own (along a path, round a
  kitchen island). Each stretch of a long hedge grows its own way, so it doesn't repeat.
- Trees and bushes look more grown: their branches carry the leaves (leaves along the twigs, not
  balls at the ends of bare sticks; no bare stubs poking out of the crown), the main limbs leave
  the trunk one above another and bend smoothly, a Lombardy poplar's rise along its stem, and a
  bush's canes come up together from one crown instead of across the lawn. Branches rise and arch
  instead of running level across the crown, the fine limbs keep the trunk's bark (a birch's white),
  and the leaves keep their green instead of greying. Each species grows its own habit: citrus a low
  globe, apple and fig low and wide, a cherry a spreading vase, a jacaranda an umbrella, an oak broad;
  lemons are pointed, pears narrow at the top, persimmons flat with their calyx. A cedar's tiers lie
  on real limbs and a Scots pine's bark turns orange gradually. In the editor a conifer takes its
  species' width with its height (a stone pine about as wide as tall, a cypress a narrow pencil).
- Hedges grow like the new trees and bushes: leaves all the way through instead of a green
  block, a clipped one never quite straight (bulges, a sagging top, shoots since the last cut),
  a natural one a row of uneven bushes, their tone drifting along the length. Each has a
  species (privet, hornbeam, beech, yew, thuja, cherry laurel, boxwood, photinia, holly, and
  hawthorn for natural ones) and follows the year: flowers, berries, autumn colours, a clipped
  hornbeam's or beech's dry leaves in winter. Each species has its own leaves (a laurel's big
  ones, a yew's needles, a thuja's fans); a clipped thuja is a smooth wall, a natural one a row
  of overlapping cones. Existing hedges become privet (clipped) and cherry laurel (natural).
- A floor plan has an *All floors* button like the 3D house: every floor side by side, and a
  floor's button goes back to that floor. `floors: all` now only sets where the plan starts.
- A robot's label moves with it while it drives, instead of jumping after it about once a second.
- The card's controls (turning, walk, time travel, layers, roof, labels) are together in one
  corner, without gaps between them, and can move: `controls_corner` picks the corner (past the
  floors, the weather, the buttons, summaries or cards already there) and `controls_direction` lays them out in
  rows or columns (*Controls* and *Controls in* in the card's editor). A plan showing all floors
  no longer offers the turning buttons, like the other plans.
- Room labels can be hidden: the card option `room_labels` (*Room labels* in the card's
  editor) shows them (the default), hides them, or gives the viewer a labels button next to
  the roof's, starting hidden on a phone, where labels crowd the house, and remembered on
  that device. Rooms with an alert keep their label
  ([#79](https://github.com/headtr1ck/homeslice/issues/79)).
- Sections show rooms, not slices: on every floor the rooms the line passes through are shown
  whole, seen from the front, their furniture whole; the floors stand on each other as they
  really are. Doors and windows in the removed front walls are dashed outlines, those in side
  walls a sign in the wall, all tappable and in the colours of their state; furniture standing
  against or hanging on a removed front wall is drawn as an outline (it would hide the room),
  still tappable. Walls and slabs a
  section cuts are drawn solid, and only the rooms it shows keep their labels, with their light
  switches. Only the lamps of the rooms shown light the picture, and people, robots and notes
  show only there (none from rooms behind them, piled onto the rooms shown).
- Sections can step: *Add a step* in the editor bends the line, so one section catches rooms
  that are not in one line. A section can look only so far (*How far it looks*): what lies
  further back is drawn faded. The editor tints the rooms a section shows and the checklist
  names rooms no section shows; on the card a sideways swipe goes to the next section
  ([#20](https://github.com/headtr1ck/homeslice/issues/20)).
- Sections on the floor plan: a plan card (`mode: plan`) has the section buttons too, and draws
  a section like the plan, flat and straight from the side, in the plan's colours.
- Simplified Chinese, translated with AI help and reviewed by a native speaker (thanks
  @zhangguangjin, [#78](https://github.com/headtr1ck/homeslice/pull/78)).
- Fixed: on a slow device, doors and windows crawled open (several seconds for one that takes
  0.6 s); they now move in real time.

## [0.3.2](https://github.com/headtr1ck/homeslice/releases/tag/v0.3.2) – 2026-12-09

Windows that tilt: Homeslice now tells a tilted window from an open one (with a tilt sensor,
a sensor that says so, or a motorised window), draws outside venetian blinds whose slats
turn, and lets you tilt shutters and windows from the card. Also fixed: mounds of snow
standing over the garden without any snow, and library pictures kept from before an update.

- **Fixed: mounds of snow without snow** over the garden's lamps and beds (they showed until
  the first snow fell and melted again).
- **The library after an update:** its pictures (the new trees, bushes and flower beds) come
  fresh with every new version, not as the browser kept them from before; and the lone *small
  tree* shape in a group of its own (*Outside*) is gone: the broadleaf tree stands for it.
- **Windows tilted or open** ([#66](https://github.com/headtr1ck/homeslice/issues/66)): a
  window's *Tilt sensor* (next to its contact) tells tilted from open: tilted shows tilted in at
  the top, paler; open swung open. A tilted window is "tilted" in the alarm notes and gets
  its own note in the rain (*Tilted in the rain*). A contact may also be a sensor saying open,
  tilted or closed, or a motorised window (a cover of device class window), which opens as far
  as it reports. The checklist suggests a window's tilt sensor from its contact's device.
- **Outside venetian blinds:** a window's outside cover can be an *External venetian blind*
  (raffstore): slats let down as far as it is closed, turning with its tilt.
- **Tilting from the card:** a long press on a window with a tilting shutter or a motorised
  window opens its controls (open and close, how far, the tilt); room panels offer the tilt
  of every cover that has one.

## [0.3.1](https://github.com/headtr1ck/homeslice/releases/tag/v0.3.1) – 2026-12-09

A garden that lives through the year: trees grow from their height in 36 species, bushes in
23 (canes, grasses, big flowers) and flower beds in 13, each budding, flowering, fruiting,
turning and standing bare as the date says; snow lies on the house and garden as deep as a
snow sensor reports. Indoors: modular wardrobes, the dishwasher as a kitchen unit's front,
door hinges left or right, a picture of your own in a picture frame, a better sorted library,
and choosing how much detail an uploaded model keeps.

- **How much detail a model keeps, chosen by looking** ([#64](https://github.com/headtr1ck/homeslice/issues/64)):
  uploading a model or downloading one from Sketchfab shows it as it came beside it as it
  would be kept, turned together, with triangles and size, and *Show the triangles*. Pick
  all of it, 50,000, 20,000, 10,000 or 5,000 triangles; *Cancel* keeps nothing.
- Simplified models look better: small parts keep relatively more triangles (a pot's foot
  no longer goes jagged under a plant's leaves), and models storing colours or texture
  coordinates as small integers are simplified too (they used to be kept whole).
- **Needs your attention:** new models keep about 10,000 triangles unless you choose more
  (before: 50,000). Models you already have stay as they are.
- **The library, sorted better:** kitchen helpers (stand mixer, air fryer, knife block,
  dish rack…) are in *Kitchen*; new groups *TV & sound*, *Pets*, *Terrace & barbecue* and
  *Trees, hedges & paths* take what crowded *Living* and *Outside*; floor lamps are in
  *Lighting*, rugs, mirrors and pictures in *Decor*, the ceiling fan in *Heating &
  cooling*, every robot mower in *Garden & play*; each group keeps like pieces together.
  Poly Haven's models no longer put barrels, cleaners and toolboxes in *Kitchen* or tools
  and weapons in *Decoration*: new groups *Utility*, *Hobby & sport*, *Office* and *Other*,
  and wild roots and branches go *Outside*, not to the house plants.
- **Wall cabinets come as one unit** (0.6 m, wider from the size choices) instead of four
  side by side. Wall cabinets already placed stay as they are.
- **The dishwasher is a base unit's front:** *Dishwasher, fully integrated*, *semi-integrated*
  (the machine's control panel above a front like the others) or *freestanding* (its own
  steel door down to the floor). The separate *Dishwasher, integrated* piece is gone from the
  library; dishwashers already placed become base units with the integrated front and look
  as before (`modern:kitchen_dishwasher` keeps working in YAML).
- **Wardrobes are modular, like the kitchen:** one *Wardrobe* frame, 0.4, 0.5, 0.75 or 1 m
  wide and 2.0, 2.2 or 2.4 m tall, with the fronts you choose: doors; one, two or three
  drawers under doors; door, open shelf, door; doors with top cupboards; glass doors; open
  shelves; or an open clothes rail. Mirrors on the doors if you like, any handle, and the
  side a single door hinges on. Put frames side by side for a long wardrobe. The one-, two-,
  three- and four-door, mirrored, drawer and top-cupboard wardrobes became this frame
  (placed ones keep their size and turn into it; the three-door one loses its single mirror).
- **Trees grow from their height and follow the year:** from a 1 m sapling with a few twigs
  to a 15 m giant, picked from the tree's heights (it grows wider with them). A broadleaf
  tree is an oak, maple, Japanese maple, linden, pink or white cherry, apple, magnolia,
  birch, ginkgo or willow, each with its own crown, bark and leaves, drawn leaf by leaf
  as scanned trees are; conifers are a spruce, pine or cypress, drawn needle by needle
  the same way; palms a coconut, date or fan palm, their trunks scarred and grown unevenly
  as real ones are (a date palm's covered in the stubs of old leaves, set in a spiral). *Season* follows the date by default, for each species its own way (pink
  cherry blossom in April, magnolias flowering on bare wood, cherries and apples in summer,
  maples red and ginkgos gold in October, leaves on the ground, bare branches in winter;
  in the southern hemisphere half a year on), or is fixed. *Variant* 1–9 grows the same
  tree another way until one suits the spot. More species from around the world: beech, horse
  chestnut, Lombardy poplar, rowan (red berries), pear, fig, persimmon (its fruit hanging on
  after the leaves), olive, holm oak, lemon and orange (evergreen, fruiting in winter), crape
  myrtle, jacaranda, eucalyptus; Nordmann fir, Japanese black pine (cloud-pruned), stone pine,
  Atlas cedar and larch (golden in autumn, bare in winter). Fruit shows in season among the
  leaves. Crowns are leaves (or needles) only, no solid
  shapes inside. The birch, fruit tree and Scots pine became
  species of these (placed ones look much like before); trees in houses now look different.
- **Bushes grow like the trees:** one *Bush* (0.3–4 m, growing wider as it grows taller)
  with 23 species from gardens around the world: cherry laurel, boxwood, hibiscus, rose,
  hydrangea, rhododendron, lilac, forsythia, camellia, oleander, bougainvillea, butterfly
  bush, holly, juniper, yew, smoke bush, blueberry, redcurrant, raspberry, pampas grass,
  silver grass (miscanthus), New Zealand flax and bamboo, each flowering, fruiting and turning in its
  season, with *Variant* 1–9. Each grows its own way: a hydrangea, rose, raspberry or
  forsythia from thin canes all from the ground, a hibiscus open with few leaves, laurel and
  box dense and green, a bamboo jointed green culms with airy sprays, the grasses only long blades with plumes standing into the winter.
  Big flowers are real flowers, not painted on the leaves: hibiscus trumpets with their
  stamens, round hydrangea heads at the canes' ends, roses, camellias, rhododendron trusses.
  The rose bush and hydrangea became species of it.
- **Flower beds through the year:** a *Flower bed* planted with tulips, daffodils, crocuses,
  irises, alliums, peonies, poppies, foxgloves, lavender, coneflowers, sunflowers, dahlias or a
  mixed border (tall at the back), each flowering in its weeks with real flowers: tulip cups,
  daffodil trumpets, spires of foxglove bells, sunflowers taller than people. Bulbs leave bare
  soil after flowering, coneflowers and sunflowers stand as dry stalks in winter, lavender stays
  grey. Choosing a flower sets the bed to its height; the finish colours the flowers (pink,
  white, blue or their own), with an edging of timber, stones or none. Flower beds you placed
  before are now a mixed border, 80 cm tall unless you set their height.
- **Older trees, bushes and beds carried over:** houses that name the earlier pieces (birch,
  fruit tree, Scots pine, rose bush, hydrangea, bamboo, ornamental grass, lavender) are
  rewritten as the new piece with that species when Home Assistant loads or stores them.
- **Pictures of the species in the inspector:** a tree's, a palm's, a conifer's and a bush's
  species each show a small picture (in flower or fruit where it has them), so you can tell
  them apart without trying each. Trees and bushes in the library look as they do on the card
  (their leaves cut out, their blossom in its colours).
- **A picture of your own in a picture frame:** upload it in the inspector (kept at most
  1024 pixels, without its metadata) and choose how it is framed: behind glass with a
  mount, a painting in a wide frame, a canvas, acrylic or a poster, each with its own
  shine. New in the house format: a piece's `picture`.
- **Snow on the house and garden** (card option *Snow lying on the house and garden*, or
  `snow_depth: sensor.…`): as deep as a snow-depth sensor says (from Open-Meteo, a ski
  resort's integration or a gauge in the garden; cm, mm, m or in), snow settles where it
  would: on the roofs, the garden's ground, the tops of hedges, trees, furniture and cars
  outside. A dusting is a thin white veil, deep snow covers everything that faces up and lies
  as a soft layer with rounded edges on the garden (with mounds over what it buries) and the
  roofs (up to a metre, seamless at the ridge), steep roofs hold less, and the snow glitters (crystals catching the light shift as the house
  turns); nothing changes indoors. No sensor? The card guide's *Snow* section has a
  ready-to-paste REST sensor for Open-Meteo's free snow depth at your home.
- **Kitchen units with one door hinge left or right** (*Hinges* in the inspector): base,
  tall and wall units.

## [0.3.0](https://github.com/headtr1ck/homeslice/releases/tag/v0.3.0) – 2026-12-07

**The house book: what to know about every piece, room and door, on the plan and on paper; Home Assistant's to-do lists and calendars where things are; summaries in Home Assistant's style; and Homeslice's AI tools on Home Assistant's new LLM system.** Houses saved by 0.2.0 open as they were: this release only adds to the format (`info` on pieces, rooms and doors/windows), and its own houses are kept in `tests/frozen/0.3.0` from now on.

### House book
- **What to know about a piece, room or door/window** ([#70](https://github.com/headtr1ck/homeslice/issues/70),
  the first part of [#67](https://github.com/headtr1ck/homeslice/issues/67)): an `info`
  block with a name, a note, links, facts, tasks (`every` 1y, 6mo, 2w, 10d or a day of the
  year, or once on a `date`) and photo file names, and `private` for what only admins
  should see. For the water shutoff, how a device works, a warranty date, the paint
  colour of a room. A private entry never leaves Home Assistant for someone who isn't an
  admin: the card, the HTTP API and their assistants get the house without it.
- **Notes for an occasion:** besides its `note`, an entry can have `notes`, each shown
  while an entity is on (`when`: a leak sensor, so the card says how to close the valve
  right when it matters), in a season or on days of the year (`during`), or always, with a
  `title` ("For the plumber") and `private` per note. The card shows the most pressing
  first.
- Notes and a task's steps are **Markdown**: bold, lists, headings, links and pictures from
  Home Assistant's `www` folder (`![valve](/local/valve.jpg)`). Pictures on other sites
  aren't loaded but shown as a link, so the house book stays local.
- The editor's inspector has a *House book* section for the selected piece, room or
  door/window, with a preview of the note as the card shows it; the house file only keeps
  what's filled in.
- **On the card** ([#72](https://github.com/headtr1ck/homeslice/issues/72)): a tap on a
  piece or door/window with an entry (and no entity) opens it: the notes that apply now
  (one whose sensor is on in red, at the top), facts, tasks with how often and when next,
  and links. A linked piece keeps its tap; a long press opens its entry, with a button to
  Home Assistant's details. A room's panel shows the room's own entry and lists what in it
  has one. Hovering a piece shows its name and its most pressing note. Private entries
  only for admins. Reminders, photos and a printable house book follow (#75, #73, #77).
- **Photos** ([#73](https://github.com/headtr1ck/homeslice/issues/73)): the editor's House
  book uploads photos for a piece, room or door/window (JPEG, PNG or WebP). Home Assistant
  keeps them small, turns them upright and drops what the camera adds, such as where the
  photo was taken. The card shows them in the entry; *Into the note* puts one into the
  note, where it fits. They are part of Home Assistant's backups and Homeslice's own.
- **Library pieces for what the house book points to** ([#74](https://github.com/headtr1ck/homeslice/issues/74)):
  a shutoff valve (lever or wheel), a gas valve, an outdoor spigot, water and gas meters,
  a CO detector, an air filter grille and a water filter, each hanging on the wall at its
  usual height. A valve links to a Home Assistant valve (a tap shows it, it never shuts the
  water by accident), the meters to sensors, the CO detector like the smoke detector.
- **What needs doing, on the plan** ([#75](https://github.com/headtr1ck/homeslice/issues/75)):
  the card shows Home Assistant's own to-do items and calendar events where they belong:
  an item naming a linked entity (`sensor.washer_state`), a piece's or door's house-book
  name or a room puts a note there (red when overdue or due today), a tap shows it on top
  of the entry or the room's panel, and **Done** completes it in Home Assistant. Pick the
  lists with `todo:` and `calendar:` or in the card editor. Homeslice keeps no lists of its
  own: items come from the app, assistants or automations, reminders and notifications are
  Home Assistant's (the card docs have automations to start from: washer done, robot bin
  full, plant needs water, a week before).
- **A printable house book** ([#77](https://github.com/headtr1ck/homeslice/issues/77)):
  editor → ⚙ → *House book* opens a book of what the house book knows. Per floor, the
  card's 2D plan with every entry numbered where it is; then each entry with what you
  tick: notes (with when they apply), photos, facts, tasks and links, private entries only
  if asked for. Print it, or save it as PDF from the print dialog.
- **Backup with the photos, also for scripts** ([#76](https://github.com/headtr1ck/homeslice/issues/76)):
  Homeslice's own backup (editor → ⚙) holds the house book's photos too, and the HTTP API
  has it for scripts that keep copies elsewhere: `GET /api/homeslice/backup` downloads it,
  `POST` restores one (admins). A restore brings a home, photos and all, to another Home
  Assistant.
- **Search on the card:** a button in the top right finds rooms and what the house book
  knows (a name, a note, a fact, a task: "plumber" finds the valve), shows where it is and
  why it matched, then goes to its floor and opens it. Arrow keys and Enter work; small
  typos and accents don't matter. `search: false` hides it.
- AI assistants get the format in their guide, and both validators check it.

### Card
- **Hide the icons of an entity type** ([#69](https://github.com/headtr1ck/homeslice/issues/69)):
  `hide: [light]` leaves out every lamp button, so the bulbs no longer cover the house;
  `hide` also takes `lock`, `binary_sensor`, `sensor`, `vacuum`, `lawn_mower`, `person` or
  any other type, and the card editor has a checkbox for each. The house still shows their
  state (lit rooms, open windows), and room panels still list them.
- **Summaries: entities as badges in Home Assistant's style** ([#69](https://github.com/headtr1ck/homeslice/issues/69)),
  where the house leaves room. `summaries: [{ type: light }]` puts a badge per room with
  lights in a strip below the house: a tap switches the room's lights, a drag up or down
  dims them, a long press opens the room. A summary can also show a badge per entity or
  a count ("3 open"), icons only, in a row or a column, over the house from its edges, and
  only on some floors. Locks, covers and sensors open their details on a tap rather than
  switching.
- **Other cards below the house:** a card in `overlays` without a place (no `top`, `left`,
  `right` or `bottom`) now goes in the strip below the house, after the summaries, and
  the house makes room for it.

### Card editor
- **Summaries and cards, placed by dragging:** add summaries (what, per room, per entity
  or a count, badges or icons) and tile cards for an entity, then drag them in the
  preview to place them over the house, or into the box below it to show them under the
  house. They keep their place from the nearest edges, in percent, so it fits wider and
  narrower cards; close to an edge they snap to a small margin.

### AI assistants
- **Home Assistant's new LLM system** ([#68](https://github.com/headtr1ck/homeslice/issues/68), thanks to Ross Campbell):
  - On Home Assistant 2026.11 or later, the Homeslice tools come with Home Assistant's
    own **Home Assistant** API for administrators, so an administrator's assistant can
    draw and change the house without adding the Homeslice API too. The **Homeslice**
    API stays for everyone else and for older versions; an assistant with both gets
    each tool once.
  - The tools have titles and say what they do: MCP clients no longer treat reading the
    guide as destructive, and MCP Server's *Read-only* option serves the three tools
    that read (the guide, the house, the check).
  - A refused save is reported as an error, so MCP clients show it as one.
- No more error with a traceback in the log for every assistant request on Home
  Assistant 2026.8 or later, and no more "blocking call" warning when the guide is read.
- The tools keep working after Home Assistant 2027.11, which stops accepting tools that
  return plain JSON objects.

### Needs attention
- The tools are renamed `homeslice__get_guide`, `homeslice__get_house`,
  `homeslice__validate_house` and `homeslice__save_house` (two underscores, as Home
  Assistant now requires). Assistants get the new names on their own; only your own
  prompts that name the old ones need updating.

### For contributors
- Dependencies updated (Vite, Vitest, Playwright, the GitHub Actions), and Dependabot
  proposes updates every Monday, grouped.

## [0.2.0](https://github.com/headtr1ck/homeslice/releases/tag/v0.2.0) – 2026-11-06

**A much bigger library, pieces that come and go with the seasons, appliances that react, and a smoother first start.** Houses saved by 0.1.0 open as they were; this release only adds to the format (`visible_during`), and its own houses are kept in `tests/frozen/0.2.0` from now on.

### Library: 528 built-in pieces
- **Redrawn in detail:** about 360 pieces, from the cars to the bathroom ceramics, with proper shapes, materials and moving parts. Marble, concrete and wood now show their texture on curved and slatted parts too, and wood grain runs along each board.
- **About 160 new pieces**, among them:
  - Smart home and media: projector, subwoofer, AV receiver, cinema seats, RGB light bars, light pillar and orb lamp, tower PC, router, ceiling access point, NAS, smart display, siren, air-quality monitor, light switches and sockets (1–3 gangs), in-wall and ceiling speakers.
  - Heating and utility: gas and oil/pellet boilers, underfloor-heating manifold, ventilation unit with heat recovery, humidifier, buffer tank, water softener, utility sink.
  - Robots and garden: robot-vacuum docks (charging, self-emptying, with water tanks), robot mowers with dock, garage and RTK antenna, ride-on mower, lawn mower, five pools (in-ground, frame, inflatable-ring, steel-wall, paddling), hot tub, sauna cabin, Strandkorb, kamado grill, sliding gate.
  - Vehicles: pickup, caravan, motorhome, trailer.
  - Seating and building: nine armchairs (club, Chesterfield, swivel, papasan…), chimney and chimney breast, columns, ceiling beams, slatted divider, steel-framed glass partition.
  - Kids and bedrooms: race-car bed, mid-sleeper, corner bunk bed, loft bed with slide, trundle bed, bedside crib, Moses basket, wall bed, sofa bed.
  - A **Seasonal** group: Christmas tree, advent wreath, candle arch, nutcracker, presents, light-up reindeer, window star, Halloween (skeleton, tombstones, ghost, cauldron, spider web, pumpkin), scarecrow, snowman, Easter bunny, tree and basket, a menorah, Diwali lamps, a Ramadan lantern and red lanterns for Lunar New Year.
- **Beds with choices:** the double and single bed now have options for the base (legs, platform, box spring, drawers, Montessori floor, futon), legs, headboard (7 kinds), what's above (four posts, a canopy with curtains, a draped crown, a house frame), bedding and its colour, and kids' rails.

### Shown only sometimes
- `visible_during` shows a piece only in a season: Christmas, New Year, Lunar New Year, Valentine's, carnival, St Patrick's, Holi, Easter, Passover, Ramadan, Eid al-Adha, Pride, Fourth of July, Mid-Autumn, Halloween, Day of the Dead, Diwali, Thanksgiving, Sinterklaas, Hanukkah, or spring/summer/autumn/winter (turned round in the southern hemisphere), or on days of the year you choose. Festivals that move follow their own calendar.
- `visible_when` now also takes a schedule, calendar, binary sensor or switch; with both, both must hold.
- Seasonal pieces come out set to their season. The editor always shows such pieces, outlined dashed on the plan.

### Card
- **Appliances react when linked:** oven windows and hob zones glow while cooking, gas hobs show flames, displays and status lights light up, toaster slots glow, the mixer turns; kitchen appliances show their time left.
- Walls keep the roof's outline when the roof is hidden, so a roof can be added for the walls and left off the view.
- A card without a house says where to draw one and opens the editor.

### Editor
- The gestures as short clips in the `?` overlay and in the editor guide.
- On a fresh Home Assistant (areas, no floors) the wizard makes a house with a room per area at the size you give; the welcome screen no longer comes back once there is a house.
- A clicked piece lands in a free spot of the room (large pieces against a wall), not on top of the last one.
- Library search puts the plain thing first ("table" → a dining table).
- The roof level previews the house with its roof; roofs on the plan show their ridges and hips.
- How far an open wall bed, sofa bed or trundle reaches shows on the plan.
- The editor's one-letter tool keys no longer also open Home Assistant's quick bar.

### Integration
- A logo and icon, shipped with the integration (Home Assistant and HACS show them from there).
- The setup dialog points to Homeslice in the sidebar.
- No more blocking-call warning at the first save.

## [0.1.0](https://github.com/headtr1ck/homeslice/releases/tag/v0.1.0) – 2026-11-04 (first beta)

> [!IMPORTANT]
> **Update to 0.0.21 first.** If you're on an older version, install 0.0.21, open your house in the editor and save it once (`Ctrl+S`). That writes it in the current format (`schema: 2`). Then update to 0.1.0. 0.1.0 no longer reads houses saved before 0.0.18.

**The first beta.** From this version on the house format is stable: a house saved by one version opens in every later one. Releases keep copies of the houses they saved (`tests/frozen/`), and both the editor and Home Assistant's validation must keep opening them. The card and the editor keep growing, so keep a copy of your house now and then (editor → ⚙ → *Download*).

### Format
- Only `schema: 2` is read. Files from before 0.0.18 with `schema: 1` (the outline on the walls' outer face) aren't read any more (see *Update to 0.0.21 first* above).
- Imports from Sweet Home 3D, SVG plans and other floor-plan cards write `schema: 2` directly. Imported lights and cameras now stay where the plan has them; before, they could shift by half an outside wall.
- Older kitchen piece names keep working (see below).

### Kitchens
- **One tall unit** with a choice of fronts: doors, drawers and doors, a raised dishwasher, oven, oven and microwave, two ovens, a coffee machine, fridge, fridge and freezer, a pull-out larder, or an open niche. It comes in widths of 30–60 cm, heights of 145, 200 and 220 cm, and with the four handle types. Older pantry, tall fridge and tall oven pieces open as the tall unit with the matching fronts.
- A **side panel** (2 cm) covers a unit's open side in its own colour, as tall as a base, mid-height or tall unit.
- Every kitchen cabinet offers the **same colours**: white, anthracite, oak, walnut, green, blue, black, grey, beige, concrete, marble and terrazzo.
- A **bean-to-cup coffee machine**.

### Editor
- **Small pieces stand on what they're put on**: drop or drag a toaster, coffee machine, lamp, plant or TV onto a worktop, table, desk, shelf or nightstand and it stands on top. The house file gets its `elevation`. Drag it off and it's back on the floor.
- Thin pieces such as side panels and mirrors can be clicked on the plan.
- Height presets for pieces that come in standard heights.

### Card
- Identical built-in pieces (a row of chairs, kitchen units) are built once and share their geometry, so wall tablets have less to build and less to keep in memory.

## [0.0.21](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.21) – 2026-11-04

### Kitchens, piece by piece
- **One base unit** for the whole kitchen, with choices:
  - **Top**: worktop, sink, gas hob, ceramic hob, electric plates, or induction with a downdraft extractor.
  - **Fronts**: drawer and door, doors, two or three drawers, panel and drawer, oven, or open shelves. Under a sink, a top drawer becomes a fixed panel.
  - **Handles**: bar, knob, handleless (a grip rail) or push to open.
  - **Widths** to pick: 30, 45, 50, 60, 80, 90, 100 and 120 cm.
- Kitchen bodies take the fronts' colour, so the sides match.
- Older sink, hob, drawer and oven units keep working: they read as the base unit with the matching choices.

### Options for built-in pieces
- Built-in pieces can offer choices (`options: {handle: knob}` in the house file), listed in the catalogue and shown as buttons in the editor. About 25 pieces with doors or drawers offer handle styles.
- Colour choices also show for pieces that name no model.
- A part such as a sink's tap may stand above a piece's height without squeezing the piece.

### Editor
- **Copy, cut and paste** furniture (Ctrl+C / Ctrl+X / Ctrl+V): pasted under the pointer, in any room or floor, keeping its turn, size and colours.
- A small **arrow at each piece's front** on the plan.
- Library groups fold shut and open (remembered; a search shows them all).
- **Walls**: a click on an inside wall selects it, slanted ones too, and the selected wall is highlighted. A wall split by a corner can have one part opened or thickened on its own (`along` pins a wall setting to one stretch).
- Floor pieces snap to walls drawn a few millimetres off straight.

### Card
- **Side view** as a look next to 3D, 2.5D and 2D; the roof's outline and balconies drawn; walls and slabs seamless. Section ends can be dragged in the editor.
- A house with one floor shows no floor buttons.
- Hovering a floor holds while the pointer passes where the floors above stood.
- A floor change no longer races the end of a hover.

### Fixes
- Garden pieces and robots stand on the lawn instead of floating.
- Stacked stairs no longer cut the floor before the upper flight's first step.
- Heavy downloaded models are simplified to about 50,000 triangles; Sketchfab downloads are read whole.
- New piece: induction hob with downdraft extractor. The wishbone chair's backrest curves round the back.

## [0.0.20](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.20) – 2026-11-03

### Seeing the house from the side
- **Side view** (card): every room at once as a plain 2D drawing. Each floor's rows of rooms stand side by side, the floors at their real heights; rooms glow while their lights are on, walls and slabs are bars, back walls show their windows and doors, stairs a step profile. Tap a room for its panel; **Turn** looks from the next side.
- **Sections**: draw a line with the editor's Section tool (C); the card gets a button that cuts the house along it, all floors, seen across the cut.

### Stairs
- Stairs in flights turn by a count of quarter turns: `turns: 0` straight, 1 an L, 2 a U, 3 round a well (four flights, for tall storeys). Each turn is a landing or winders (`turn: landing|winders`).
- `shape: curved`: a half ring with an open middle, like a hall stair (next to `spiral`).
- `stringers: sides|centre|none` for open steps.
- Turning stairs get a handrail along the inside of their turns. Older `l_turn`/`u_turn` files keep working.

### Buildings of their own
- A garage with a loft: such a building can have upper floors. Its settings count for all of them; its stairs cut the loft's floor; the roof sits on top.

### Editor
- A short guided tour, offered once to someone new (six things to do, each ticked off when done), restarted from `?`.

## [0.0.19](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.19) – 2026-11-03

### Buildings of their own
- Rooms drawn apart from the house (a garden shed, a detached garage) are a building of their own: outside walls (never the house's party wall), a slab and a roof.
- One of its rooms sets the building's roof (shed, gable, hip, flat; pitch; covering), wall thickness and outside finish: `building: {...}`, also in the room's panel.
- `open: true` makes a carport: a roof on posts, no walls.
- The detached demo house has a timber garden shed and a carport.

### Stairs
- New shapes: L-shaped with a landing (`l_turn`), and spiral round a post.
- A handrail of glass, metal or wood on the open side, and a railing round the well on the floor above (not where you step off, nor along walls).
- Open (floating) or solid steps, in any floor finish.

### Backups
- Poly Haven models and textures move to `<config>/.cache/homeslice`, which Home Assistant's backups leave out; they download again by themselves after a restore.

## [0.0.18](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.18) – 2026-11-02

### Starting a house

- **A start screen**: a greeting, and where to start from least work to most, each option saying what your Home Assistant already has: an AI assistant (with your floor plan photos and robot maps), tracing your floor plan or robot maps, a file, your floors and areas, or an empty house.
- **Trace your floor plan or robot maps**: per floor, a robot map and/or a floor plan image. Floors without a map get guidance: carry a robot there, or have Home Assistant catch the map live while the robot works (even with the editor closed). The start goes on exactly where you left it.
- **Several images under a floor** (up to four, e.g. the floor plan beside the robot's map), switched with `N` or the button on the plan.

### Walls

- **Every line is a wall centre now (schema 2)**: the outline too; outside walls are centred on it, so snapping and lining up work the same everywhere. Older houses load converted and stand exactly where they stood (doors, windows, furniture kept in place); the editor saves them as schema 2.
- **Outside walls stay linked between floors**: dragging one moves the floors above and below in line with it (Shift: this floor only); the other floors' outside walls show dashed, and dragging snaps to them.
- A shared (party) wall leaning a few centimetres no longer jumps to the outer walls' thickness.
- The checklist finds room sides running just inside an outside wall (two walls side by side) and puts them on it.
- Every inside wall can be selected, also one with a room on one side only.

### Editing

- **Search (`Ctrl+K`)**: any tool, setting, floor or room by name or another word for it ("terrace", "fence", "curved wall", "kitchen").
- **Tips** the first time you draw a room, a wall, a door or window, or stairs.
- Pressing the same spot again selects what lies underneath (stairs under stairs, a door under a lamp…).
- A door or window dragged onto another wall moves there.
- A clicked corner is selected; Delete removes it.
- Turn (90°/180°) or move a whole floor, with its floor plan image.
- Façade windows show their style (a window over a fixed pane can now be picked).

### Card

- **A robot's map on the floor** while it cleans, the cleaned area growing live (tick it on the robot map's backdrop in the editor).

### Models

- **Downloaded models stay small**: the pictures in Sketchfab models and uploads are scaled down to 1024 px (often a tenth of the size), keeping backups and tablets light. Models downloaded before are done once by themselves.

### Removed

- Reading rooms off robot maps automatically: furniture hides walls and open doors look like no wall, so tracing over the map gave better results.

## [0.0.17](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.17) – 2026-11-02

### Drawing a house over a floor plan
- **A room drawn over others takes its space from them.** Its sides along existing walls create nothing new; those walls are cut at its corners and only its inner sides become walls. A room it covers wholly goes; one it cuts in two keeps the larger piece. Furniture, lamps, doors and windows in the covered part move to the new room, in place.
- **A wall drawn along existing walls** adds only the parts where there is none yet.
- **Snapping to walls:** wall ends and corners land exactly on another wall, and dragged walls line up with parallel walls (centre line or either face).
- **Automatic outline (`outline: auto`):** each floor's outside walls follow its rooms (overhangs included, balconies and gardens left out). New houses use it. Untick *Follow the rooms* to fix the outline.
- **Rooms inside rooms** are holes in them; *Same room as …* makes a walled-off alcove part of the same Home Assistant area.

### Robots (#2)
- **Rooms from the robot's map:** with a Roborock map placed as the floor plan image, *Rooms from this map* reads the rooms off its colours and names them after the robot's rooms. A Home Assistant area with the same name is assigned at once.
- The demo's robots now drive a tour.

### Doors and windows in every mode (#63)
Every door and window with a cover, lock or contact can be tapped in 3D, 2.5D and the plan. In 2.5D, windows above the cut are drawn as outlines; on the plan, each window gets its symbol. Open ones are orange, and in 3D they're outlined through walls and awnings. The garage door opens on a tap.

### Also
- **Sketchfab:** downloaded models are listed below the search, and every result has a download button.
- On phones, the note of what a tap did sits top left.
- **A short README, with the details in docs/:** card, editor, YAML format, AI assistants, robots, development.

## [0.0.16](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.16) – 2026-11-02

Drawing a house with walls now works the way you'd expect: closed shapes become rooms, rooms can sit inside rooms, and Home Assistant areas go where you drop them.

### Rooms from walls
- **Closing a shape with walls makes a room right away.** If the shape is cut out of an existing room, that room keeps the rest. If it lies entirely inside a room (a closet, a shaft), it becomes a hole in that room. Undo takes back only the room and leaves your walls.
- **Rooms without a Home Assistant area say "Unassigned room!"**, with a button that opens the assign tool. This includes balconies and terraces.
- **Same room as …**: a room walled off inside or next to another (an alcove behind an opening, a walk-in wardrobe) can share that room's area with one click. The area's automatic lamps go to the larger room only.
- **Small gaps close shapes too:** a wall that stops up to 5 cm short of another, or slightly overshoots it, still counts.

### Assign tool (`A`)
Drag a Home Assistant area onto a room or a closed shape; the shape lights up with the area's name before you let go. On touch screens, tap an area, then a shape. The list puts this floor's areas first and greys out the ones already placed. It warns when the level isn't linked to a Home Assistant floor.

### Tools
- **Sub-tools open in a flyout** beside their toolbar button (below it on phones):
  - Rooms & walls
  - Doors/windows & stairs
  - Furniture sources
  - **Energy & robots**: new, split into two sub-tools
- **Drawing tools take every press:** starting a wall on a door, window or lamp draws instead of selecting it.
- **The room tool always makes a room.** Balconies and terraces come from the balcony tool.

### Fixes
- Walls you draw that meet at a corner no longer leave the corner chipped.

## [0.0.15](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.15) – 2026-11-02

An editor release: easier to find things, and drawing that behaves as expected.

### Tool groups
- Related tools share one toolbar button. Their sub-tools are named in the header, so they never cover the plan:
  - **Rooms:** Room `R`, Wall `W`, Railing `G`, Balcony `B`, Divider `X`
  - **Openings:** Doors & windows `D`, Stairs `S`
  - **Furniture:** the library sources (Built-in, Poly Haven, Sketchfab, Custom)
- Each group's button shows the sub-tool used last. The shortcuts still jump straight to a sub-tool.

### New: the divider
Drag a line across a room to make two rooms with no wall between them, like an open kitchen and its dining area. The larger part keeps the room's area; the new part is selected so you can give it its own. Furniture, lights, cameras, roof windows, doors and windows stay in place, with the part they're in.

### Drawing fixes
- **Double-clicking a wall adds a corner** where you clicked, so rooms can take any shape; double-clicking a corner removes it. Before, the double-click did nothing.
- **Wall and railing tools stay active** after each line; one Esc leaves them.
- **A new wall can start on another's end:** free-standing walls' ends are snap points now.
- **Free-standing walls can be dragged by their middle** to move them as a whole.
- Every tool has its hint (the balcony and railing ones were missing); a test now checks this.

## [0.0.14](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.14) – 2026-11-02

### Sketchfab in the library (#7)
- Paste your own Sketchfab API token in the editor's Sketchfab tab. Home Assistant keeps it and only sends it to Sketchfab's API; browsers never see it, and Homeslice's export leaves it out.
- Search finds what your account may download: free models of any licence and the ones you bought. Click or drag a result onto the plan: it's downloaded into Home Assistant once, checked like an upload, and keeps its author and licence.
- Backups and 3D exports are never held back, but they tell you which models are for your own use only and which need credit when shared.

### Editor
- **Balcony & railing tool (`B`)**: drag an area for a balcony or terrace, a line for a railing.
- **+ Roof** right under the floors in the level list: the roof as its own level, with presets, more parts and solar panels.
- **Roof windows belong to their room**: placed by plan position on the floor under the roof, with their blind, contact and rain warning in the room's panel.
- **Wider or narrower side panel**: drag its edge (kept per browser; double-click resets it).
- **Placeholder while a model downloads**: a spinner where it will land, with the download size for Sketchfab models.

### Housekeeping
- Downloads clean up after themselves: Poly Haven models/textures and Sketchfab models that no house has used for a week are removed (Poly Haven ones come back by themselves if used again). Your own uploads stay.
- Roof and piece textures from Poly Haven are now fetched for imported houses too.
- The browser tests now run on Playwright's test runner, split across named CI jobs.

## [0.0.13](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.13) – 2026-11-02

### New

- **Curved walls**: bow any wall of a room or of the outline (`curves: [{edge, bulge}]`, or in the editor under Curved walls). Rooms along a bowed outside wall bend with it, a garden outside it bends the other way, and doors and windows follow the arc.
- **Roof terraces**: an outdoor room inside the outline on the floor under the roof, reaching the eave. It gets its own decked floor, a door from the room next to it and a railing along the open edges, and the roof above it is cut away (one texture across the cut slope).
- **The roof on the card** (`roof:`): always shown, always hidden, or a roof button for the viewer starting shown (`toggle`) or hidden (`toggle_hidden`), remembered per device.
- **Your own pieces**: a house can bring pieces built from boxes, cylinders, tapers and spheres in finishes (`pieces:`, used as `model: piece:<id>`). Build them in house settings, find them in the library, and share them as a file (packs are checked before they are added).
- **Balconies in one go**: a room drawn outside the house on an upper floor becomes a balcony with a railing.
- **Robots drive** to each new position at a robot's pace instead of jumping.

### Fixed

- Picking a roof level (it has no rooms) broke the camera for every floor after it. It now frames the roof.

## [0.0.12](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.12) – 2026-11-02

### Bring your house over

- **Plans from other 3D floor-plan cards**: their plan exports, backups, `.storage` files and simple hand-written format. You get floors, rooms with their areas, open-plan walls, doors and windows with blinds, contacts and locks, furniture, lamps, cameras and stairs; anything that has no place yet is listed.
- **SVG floor plans** (as used by SVG floor-plan cards): closed shapes become rooms, and elements named after entities become lights and devices.
- Imports now get an outline traced around the rooms. Sweet Home 3D houses had none and could not be used as they were.

### On the card

- **Lamp groups**: pieces on one light share one button, and `with: [light.b, …]` makes a lamp switch and dim others too.
- **Lamps under a sloped roof** hang from the slope: pendants, downlights, strips and their buttons.
- **Railings anywhere**: a free wall line can be a glass, metal or wood railing (galleries, stairwell edges).
- **Split levels**: a floor at its own `elevation` (a garage half a storey lower, a mezzanine).

### Demo

- Three more demo houses on https://headtr1ck.github.io/homeslice/: a detached house, an apartment and a terraced house.

## [0.0.11](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.11) – 2026-11-01

### On the card

- **State rules** (`rules`): give any entity a pulsing ring, a tint on its piece, an icon or a text label (`{state:1} {unit}`) while its state or reading matches. No code needed.
- **Warnings strip** (`warnings: true`): alarms, leaks, smoke, jammed locks, silent sensors and robots that need something. A tap flies to the room.
- **Tooltips** on desktop: hovering a linked piece shows its name, its state and when that changed (`tooltips: false` to turn off).
- **Pieces that do things**: a sprinkler sprays while its valve is open, pool and pond water lights up with its light (in that light's colour) or pump, a picture frame shows an `image` entity's picture, and a new 3D printer.
- **Pets** in `people` (`pet: true`): drawn small, with a paw, from any tracker.
- **Inside blinds** next to the outside shutter (`blind: cover.…`, `blind_style: roller | venetian`); venetian slats turn with the tilt.
- **Top-hung windows** and **lift-and-slide doors**, opening with their contacts.
- Pieces that are only there **while a helper is on** (`visible_when`): a guest bed, the Christmas tree.
- Trees and other tall garden pieces **turn see-through** when they stand in front of the rooms.

### Actions

- **`homeslice.announce`**: shows a message on every open card (at a room, if you name one) and speaks it on that room's speakers.

### In the editor

- **Duplicate a floor**, and move a room (with its doors and windows) or a piece to another floor.
- Inside blind and blind style on windows; "only shown while on" on pieces.

## [0.0.10](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.10) – 2026-11-01

### On the card

- **Media panel**: a tap on a TV or speaker opens a small panel: what plays, play/pause, previous/next, volume and mute, its sources, and HA's media browser.
- **Door locks**: give a door `lock: lock.…` and its lock shows on it; a tap locks or unlocks, jammed is marked.
- **Sensor health**: a door or window contact that is unavailable (or silent for `sensor_timeout` hours) gets a note.
- **Alarm**: while an alarm panel is triggered, the open doors and windows and the rooms with movement are marked.
- **Climate hints** (`climate_hints`, also a viewer layer `climate`): *air the room* when it is humid and the air outside is drier, *mould risk* from 70 %.
- **Smooth heatmap** (`heatmap_style: smooth`): readings blend across each floor from the room middles and placed sensor pieces.
- Thermostats and AC units count as a room's temperature and humidity when it has no sensor.
- **Tap feedback**: a short note says what a tap or a drag did ("Kitchen: lights off"); `feedback: false` hides it.
- **Two-finger pan** on touch screens and trackpads; a pinch still zooms; double-click resets.

### In the editor

- **Floor plan images**: straighten a crooked scan by clicking along a wall, a rotation field for fine turns, and the scale line stays as a ruler showing its length.
- A smart lock picker on doors.

### Development

- The CI jobs have readable names.

## [0.0.9](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.9) – 2026-11-01

### Highlights

- **Live demo**: try Homeslice in the browser at https://headtr1ck.github.io/homeslice/ — a furnished showcase house with a pretend Home Assistant (lights, covers, awning, garage, AC, car charger).
- **Showreel** in the README: looks, 2D/2.5D/3D, day and night, lights and shutters.

### Editor checks

- A house needs at least one entrance, and every room must be reachable from it through doors, openings, full-height windows, open walls or stairs.
- Furniture standing more than 5 cm inside a wall is flagged.
- Furniture snaps to the room side of a wall, not the outer face.

### Rendering

- No more shimmer at wall corners and T-junctions.
- Lights are grouped per floor so they no longer flicker while rotating, also with more than 8 lit rooms.
- Lamp buttons sit at the lamp's height.
- The awning rolls into a cassette and follows its real opening percentage.
- White and blueprint looks show furniture in a lighter shade, door swings in the theme colour, and lights in blueprint blue.
- Kitchen and bathroom sinks are visible.

### Development

- Browser tests run side by side, locally and in CI (5 shards): CI went from ~8 to ~4 minutes.

## [0.0.8](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.8) – 2026-11-01

### What's new

**Roofs**
- A roof level: the roof as the top level of its own, made of parts. Each part has its own rectangle, shape (gable, hip, single slope, flat), ridge (left–right, up–down or any angle), pitch, overhang and covering
- Roofs that start lower: a part's `offset` can be negative (a roof starting on the floor below), and the walls under it are cut along the slopes
- Presets: gable left–right, gable up–down, Tuscan, hip, single slope, flat
- Coverings: clay and dark clay tiles, concrete tiles, slate, shingles, standing-seam metal, green roof (or Poly Haven roofing)
- Roof windows with an outside shutter (follows its cover) that tilt open with their contact
- Dormers (gable or shed)
- Pieces on the roof: solar panels (rows × columns in one go) and a satellite dish, lying on the slope
- The house's single `roof:` still works and moves to a roof level with one click

**Card and house**
- Layers viewers switch on the card (energy, heating, heatmap, readings, presence), kept per device
- Balconies and roof terraces: outdoor areas with a glass, metal or wood railing

### Needs attention
- Restart Home Assistant after updating (validation rules for the roof level)
- New in the house format: levels `kind: roof` with `roofs`, `roof.shape/finish/windows`, room `railing`

## [0.0.7](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.7) – 2026-11-01

### What's new

**On the wall tablet**
- Room panel: cameras, scenes and scripts, more devices and sensors; `room_panel: false` turns it off
- Readings on the room labels (`values`): temperature, humidity, CO₂, PM2.5, VOC, with a dot when out of range; own colour steps (`thresholds`)
- Lamp buttons are glowing bulbs (`lamp_style: circle` for the old discs); right click = long press
- Own tap and hold actions per entity (`actions`)
- Kiosk: `idle_return`, `night` dimming, `idle_orbit`, `clock`
- Shortcut buttons for scenes, scripts and switches (`buttons`)
- Notes: a window open in the rain, a power outage (`rain`, `power_outage`)
- Other cards on the house card, in front or behind (`overlays`)

**In the house**
- Stairwells are dark shafts when the floor below is hidden
- Underfloor heating glows while it heats (room `underfloor`, card `heating: true`); radiators glow warm
- Notes above pieces: bins on pickup day, thirsty plants, post, an appliance's time left (`badges`)
- TVs show the cover art of what plays; speakers pulse with the music
- Cars on their spot only while they are home, with their readings (`readings`)
- More readings in energy callouts (`details`), e.g. a heat pump's COP and hot water
- Weather: a badge, rain, snow and fog around the house (`weather`); today's sun path (`sun_path`); at night lit rooms throw their light onto the garden
- Time travel: replay the last day (`time_travel`)
- Walk through the house at eye level (`walk`)
- People in the room their tracker names (`people`)
- Voice: the `homeslice.show` action and an Assist blueprint ("Show the kitchen")

**Editor and library**
- Backup and restore of everything (houses, plan images, uploaded models)
- Tags in the catalogue decide what a piece links to and does
- New pieces: five radiators, a wheelie bin, two letterboxes
- French, Dutch, Spanish, Italian and Polish (machine translated, corrections welcome)

### Needs attention
- Restart Home Assistant after updating (new action, websocket commands, validation rules)
- The house format gained `underfloor` (rooms), `readings` (furniture) and `details` (energy); older houses stay valid

## [0.0.6](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.6) – 2026-11-01

Linked devices come alive, new looks and plans, cameras, a wall view, an importer — and about 45 more pieces. No paywall, no premium features: everything is free.

### Devices in the house
- **Linked pieces show their state:** TV and monitor screens light up, fires burn, fans and outdoor units turn, washers and dryers run, curtains follow their cover, air conditioners and heat pumps show heating (orange) or cooling (blue), smart-home sensors light their status (alarms red)
- **Doors and windows open with their contacts:** doors swing by their hinge, windows tilt, sliding doors slide
- **Garage doors** roll up as far as their cover reports (or open with a contact)
- **Lamp gestures:** drag a lamp button up or down to dim, hold it for the room or the light's details; hold a linked piece for its details
- **Light types:** spots (a row of downlights on one light), LED strips and indirect wall light
- **Cameras** on the plan: where they hang and what they see, red while motion is on; a tap shows the picture

### Looks and views
- **Themes:** day, night (dark, glowing light at the foot of the walls), auto (night after sunset), a white model and a blueprint
- **Plans:** a drawn 2D plan (dark walls, door swings), a tilted plan with low walls (`mode: tilted`), all floors side by side (`floors: all`), swipe between floors on phones
- **View buttons:** turn, from above, tilted, and keep a start view on this device
- **Follow events:** the card turns to where a doorbell, contact or alarm goes active, says what, and goes back
- **Lux and heatmap:** rooms as bright as their lux sensor reads; floors tinted by temperature, humidity or CO₂
- **Quality:** `quality: low` for weak wall tablets (`auto` picks it on weak devices)

### Editor
- **Wall view:** one side of a room from inside, with gaps and heights; drag doors, windows and pieces along the wall and up
- **Compass** with real north; directions now say top, bottom, left and right
- **Import from Sweet Home 3D** (.sh3d): rooms, doors, windows and furniture as YAML to check
- Pick a light's type and drag its spots and strip ends on the plan; add cameras to rooms

### Library
- **Heating & cooling:** wall, flat wall, ceiling cassette, under-ceiling and floor air conditioners, outdoor units on feet or a wall bracket
- **Smart home:** smoke detector, leak, motion and contact sensors, thermostat, climate sensor, smart plug, video doorbell, security camera, hub, smart speaker, alarm keypad
- **More:** filing cabinet, whiteboard, cordless vacuum, step ladder, tool wall, motorcycle, e-scooter, barrel sauna, gazebo, patio heater, outdoor shower, hose reel, bird bath, slide, play kitchen, record player, games console
- **Better cars:** flowing lines, wheel arches, proper rims

### Needs attention
Nothing: houses from 0.0.5 load unchanged. New house fields (light `type`, `spots`, `to`, `height`; room `cameras`) are optional.

## [0.0.5](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.5) – 2026-11-01

More pieces, better trees and fabric: the built-in library now has 379 pieces.

### Library
- **Trees grow branches:** deciduous, birch and fruit trees have a trunk, limbs and branches with gaps in the leaves, and bark with a texture. The conifer is now a spruce with drooping branches and needles.
- **Woven upholstery:** sofas, armchairs, beds, upholstered chairs, poufs and curtains have a woven fabric texture in their colour
- **Hobby & sport** (new group): fitness equipment, billiard, table tennis, table football, a dartboard, projector screen, guitar, drums, keyboard, pet things
- **Decor & kitchen things** (new group): vases, fruit bowl, candles, globe, photo frames, terrarium, stand mixer, knife block, bread bin, pots, dish rack
- **Climate:** radiator, split air conditioner, fans, air purifier, dehumidifier
- **Outside:** carport, bin store, firewood shelter, pizza oven, Adirondack chair, cantilever parasol, swing bench, outdoor rug, tall planter, shade sail

### Needs attention
Nothing: houses from 0.0.4 load unchanged.

## [0.0.4](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.4) – 2026-10-31

Paint your house, link lamps and devices, and a calmer card: one floor at a time, lamps that light their rooms.

![The demo house at night](https://raw.githubusercontent.com/headtr1ck/homeslice/main/docs/images/card-3d-night.jpg)

### Floors, walls and facade
- **Finishes:** pick a finish for a room's floor and its walls, one wall in another finish (an accent wall), and the house's facade
- **56 built-in finishes**, drawn at their real size:
  - **Wood:** oak planks, herringbone, chevron, parquet, walnut
  - **Tiles:** large tiles, terrazzo, hexagon, checkerboard, cement, subway, zellige
  - **Stone and concrete:** concrete, marble, slate, travertine, stone flags
  - **Carpet and sisal**
  - **Paint and paper:** paints, limewash, wallpaper
  - **Panels:** acoustic panels, veneer, beadboard, cladding
  - **Brick**
  - **Outside:** lawn, paving, gravel, decking, cobbles, render
- **Poly Haven's 638 photo textures** (CC0) in the same picker. Home Assistant downloads a texture once when you pick it, and cards draw it at its real size.
- **Shared textures:** furniture in oak, walnut, marble, concrete or terrazzo uses the same textures as floors and walls

### Lamps and devices
- **Lamps light up:** a lamp linked to a light lights up its bulbs and shades in the light's colour and brightness
- **Taps:** tapping a linked piece toggles lights, switches and fans, and opens Home Assistant's details for TVs, climate, vacuums…
- **Room light:** lamps that are on light their rooms (walls, floors, furniture), most of all at night
- **Picker:** the link picker searches entities by name, id and device

### Card
- **One floor at a time:** picking a floor slides the others away (above rises, below sinks) instead of showing them half transparent. Hovering lifts the floors above away.
- **Lawn:** a better lawn, and outdoor floors on the ground level are solid

### Library
- **About 330 built-in pieces, including:**
  - **Living:** wood stoves and fireplaces (open, built-in, glass), pianos, aquarium, pictures, curtains
  - **Seating:** more sofas, dining chairs with arms
  - **Tables and desks:** tables, standing and corner desks
  - **Bedroom and kids' room:** beds, cot, toys
  - **Utility and energy:** heat pump indoor unit, battery, inverter, fuse box, network cabinet, workbench
  - **Garden furniture**
  - **Plants:** hedges and plants
- **Groups:** Office and Kids are groups of their own
- **Poly Haven:** offers 485 of its 521 models
- **Cabinets:** show their doors and drawers, and glass cabinets show what's inside

### Also
- **README pictures:** the card by day and at night, one floor, the plan and the editor
- **Model security:** uploaded and downloaded models may not load files from other sites

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## [0.0.3](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.3) – 2026-10-31

Every piece of furniture is now drawn by Homeslice, fitted to its size, with a finish and often a second colour.

### Furniture library
- **One built-in library** of about 250 pieces, in groups: living, dining, kitchen, bedroom, hall, bathroom, lighting, utility, plants, outside, garden & play, cars & bikes
- **Kitchen piece by piece:** base units, drawers, sink unit, gas, ceramic and old electric hobs over ovens, oven, dishwasher, corner unit, tall and mid-height cupboards, tall units with fridge or oven and microwave, glass and open wall units, chimney hood, free-standing and side-by-side fridges, microwave, capsule and espresso machines, toaster, kettle, bin
- **Bathroom:** toilets and bidets (oval or squared, wall-hung or standing, pre-wall), basins (wall-hung, small, pedestal, vessels, vanities), walk-in, niche, corner and quadrant showers, oval, round, square, built-in and corner tubs, whirlpool
- **Seating:** cantilever, upholstered, Windsor, wishbone and folding chairs, stools, benches, wingback, lounge chair and ottoman, rocking chair, hanging egg chair, bean bag, pouf
- **Lighting:** pendants (dome, glass globe, linear, cluster, rattan), chandelier, ceiling light, spot track, wall lights, table, desk and floor lamps
- **Wardrobes** with one to four doors, drawers, mirrors, top cupboards or legs, chests of drawers, bookcases of every kind
- **Plants:** monstera, peace lily, rubber tree, kentia and areca palms, fern, dragon tree, yucca, ZZ plant, pothos, cacti, succulents, aloe, bird of paradise, money tree and more, with pots in eight colours
- **Garden & play:** grills, fire pit, raised bed, greenhouse, shed, pool, trampoline, swing, playhouse, sandbox, rain barrel, compost, wheelbarrow, robot mower, rotary dryer, wheelie bins, heat pump, fences, gate, paths, trees and more
- **Cars & bikes:** hatchback, estate, SUV, van, sports car, bicycle, bike rack, wallbox

### Editor
- **Second colour** (`accent`) for legs, frames, lamp stands, taps and worktops; wood, marble and concrete finishes show their texture
- **Search** finds aliases in English and German and matches every word ("shower glass", "spülmaschine")
- The "Mounted" menu is gone (each piece knows where it goes); a switch turns snapping to walls and other pieces off, and Alt does it for one drag

### Changes
- **Kenney models are no longer bundled.** Pieces with `model: kenney:<name>` still load and show their type's built-in piece. Cards showing detailed furniture draw the type's built-in piece for pieces without a model.
- **Model security:** uploaded and Poly Haven models may not load files from other sites, and Poly Haven downloads bring only model and image files. CI checks every model in the repository.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## [0.0.2](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.2) – 2026-10-31

Still an **early alpha**: the house format, the card's options and the editor can change between versions, and there will be bugs. Keep a copy of your house (editor → ⚙ → Download YAML).

**Furniture**
- The library has five sources: **Built-in** (simple shapes), **Modern** (new: 86 pieces drawn by Homeslice to their size: a wider sofa gets more seats, a wardrobe more doors, a kitchen run more units; each with finishes like oak, walnut, white or fabric colours), **Kenney** (now 156 low-poly models), **Poly Haven** (realistic models, downloaded into Home Assistant once when placed) and **Custom** (upload your own `.glb`).
- Modern pieces include sofas (straight, corner, chaise), wardrobes (hinged, sliding with mirrors, open), cube shelves, kitchens with island, tall and wall units, low boards (standing and hanging), TVs on a board or the wall, soundbar, speakers, lamps, rugs, mirrors, beds, hall furniture and letter boxes, a full bathroom (wall-hung toilet, bidet, vanities, walk-in shower, freestanding tub), detailed indoor plants and a garden (trees, shrubs, grasses, hedge, flower beds, lavender, lounger, parasol).
- Every piece has its own height; furniture can be linked to an entity (a floor lamp glows when its light is on); pieces are drawn on the plan from above at their size and can be mirrored.

**Doors & windows**
- A library of kinds: single, double, triple and fixed windows, windows over a fixed pane, floor-to-ceiling panes, doors, glass doors, sliding doors, white entrance doors with frosted glass, openings and arches, garage doors; the plan shows how they open.

**Editor**
- Tools instead of phases, with a hint bar (also on phones) and visibility toggles; a New house button.
- Walls snap straight or to 45°; on touch screens a magnifier shows what's under your finger while dragging.
- Stairwells cut the floor they arrive on.

**Card**
- Rooms show presence (motion, occupancy) and leak, smoke and gas alarms in red (option `presence`).

**Other**
- German: repair messages translated, numbers in your Home Assistant number format.
- Pull requests that change the furniture library get a comment with pictures of what changed.

**Install / update:** HACS → Custom repositories → `https://github.com/headtr1ck/homeslice` (type *Integration*). After updating, restart Home Assistant.

## [0.0.1](https://github.com/headtr1ck/homeslice/releases/tag/v0.0.1) – 2026-10-31

First public version of Homeslice. **This is an early alpha**: the house format, the card's options and the editor will still change between versions, possibly without migration, and there will be bugs. Keep a copy of your house (editor → ⚙ → Download YAML).

**What's in it**
- **Card:** your house as an exploded 3D view, or a flat 2D floor plan (`mode: plan`), with live lights, blinds, window contacts, temperatures, awnings, room popups (a bottom sheet on phones), an optional roof, light from the real sun, an energy overlay (solar, battery, grid and devices with animated flows) and robot vacuums and mowers.
- **Editor** (sidebar page *Homeslice*, admins only): start from Home Assistant's floors and areas, trace rooms over a floor plan image, walls with snapping and lengths you can type, doors and windows with their blinds and contacts, stairs, lights, a furniture library (CC0 models by Kenney), energy items and robots, a checklist that links blinds and contacts, undo/redo, the whole house as YAML.
- English and German.

**Install:** HACS → Custom repositories → `https://github.com/headtr1ck/homeslice` (type *Integration*), then add the integration. See the README.

Feedback and issues are very welcome.
