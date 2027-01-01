import { isAccentLight } from "../model/tiles";
import { LitElement, css, html, nothing, svg, unsafeCSS, type PropertyValues } from "lit";
import { HEATMAPS, HEATMAP_STEPS, areaEntities, roomValues, type AreaValue, areaPopup, roomReading, daylight, stepColor, stepBlend, contactOpen, coverFeatures, lockFeatures, lockOpens, coverOpen, windowState, lightsLook, type Hass, type PopupSection, alertIcon, areaSensors, type AreaSensors, alarmTriggered, climateHint, hardAlerts, entityName, isIcon, roomHeating } from "../ha/hass";
import { CORNERS, type REVERSE_DRAG, positionOf, isEntity, isFloors, isPreset, isJoined, isTiles, isRooms, layoutOf, linesOf, looksOf, modesOf, offeredChoices, planTurn, roomParts, roomsNamed, buttonsOf, columnsOf, excluded, showOf, SETTABLE, shownOf, unknownControls, usualFloors, withControls, type Control, type ControlGroup, type Look as LookName, type Mode, type PlanTurn, type Position, type Preset, type Shown, type RoomShow, type SmallButton, type Tool, type RoomAction } from "./controls";
import type { Rect } from "../render/fit";
import { placeCards, type Placing } from "./placing";
import { popupStyle, spanClasses, type PopupLayout, type PopupOverride } from "./popup";
import { accessPoints, apOnline, clientsOf, inTrouble, looksLikeSignal, meanQuality, RADIOS, sameDevice, signalIcon, signals, type Signal, type SignalKind } from "../ha/signal";
import { allOff, isBlind, moveBlinds, type AllOff } from "../ha/alloff";
import { formatNumber, loadLanguage, localize, type StringKey } from "../i18n/localize";
import { expandHouse } from "../model/expand";
import { labelPoint, pointInPolygon, signedArea } from "../model/geometry";
import { walkStep } from "../model/walk";
import type { FurnitureMount, FurnitureType, House, InfoInput, Issue, Room, Side, TaskInput, Vec2 } from "../model/types";
import { defaultKind, kindTags, type Tag } from "../model/modern";
import { areaLightRooms, listedLights, placeLights, type PlacedLight } from "../model/lights";
import { deriveWalls, innerPolygon, type Wall } from "../model/walls";
import { cardRoom, cardRooms, clearedOutdoors, names as isRoom, onlyRooms, piecesOf, type CardRoom, type CardRooms } from "../model/rooms";
import { sideDrawing, sideLayout, type SideDrawing } from "../model/sideview";
import { stairTreads } from "../model/stairs";
import { conditionKey, inSeason } from "../model/seasons";
import { snowMetres } from "../ha/snow";
import { formatPower, readEnergy, type EnergyPrefs, type EnergyReading } from "../ha/energy";
import { pollPosition, polledPositions, readRobot, robotAlerts, robotStatus, type RobotReading, type RobotStatus } from "../ha/robots";
import { deviceLook } from "../ha/devices";
import { activation, whereIs } from "../ha/follow";
import { ruleMatches, ruleText, type StateRule } from "../ha/rules";
import { summaryBadges, summaryOver, summaryShown, type SummaryBadge, type SummaryConfig, type SummaryTexts } from "../ha/summaries";
import { placedOver } from "./placement";
import { markdownCss, plainText, renderMarkdown } from "./markdown";
import { photoSrc, signPhotosWith } from "../ha/photos";
import { nextDue, notesNow, ON_STATES, taskWhen } from "../model/info";
import { hasEntries, searchHouse, type Found } from "./search";
import { placeOf, urgency, type Item, type Place } from "./attention";
import { clockText, isNight } from "../ha/kiosk";
import { sunPath, sunPosition } from "../ha/sunpath";
import { HISTORY_DOMAINS, loadHistory, statesAt, type History } from "../ha/history";
import { pieceBadge, readsPower } from "../ha/household";
import { weatherEffect } from "../render/weather";
import { ENERGY_COLORS, HouseRenderer, viewOptions, type Look, type ViewOptions } from "../render/scene";

export interface HomesliceCardConfig {
  type: string;
  house?: string;
  /** What Homeslice's actions call this card (`card: hall_tablet` in homeslice.show, home and announce: only there). */
  name?: string;
  /** Camera and look: azimuth, elevation, projection, explode, show_outdoor, roof, … */
  view?: Partial<ViewOptions> & { cut_height?: number; cut_below?: number; cut_walls?: ViewOptions["cutWalls"]; show_outdoor?: boolean };
  /** Fixed height in px; by default the card follows the house's shape. */
  height?: number;
  /** Popup overrides keyed by room id or area id. */
  popups?: Record<string, PopupOverride>;
  /**
   * Own Lovelace actions per entity, for the pieces and lamps linked to it, e.g.
   * `light.hall: { tap_action: { action: more-info }, hold_action: { action: perform-action, perform_action: script.night } }`.
   * Without one, lights and switches toggle on a tap and a long press shows their details.
   */
  actions?: Record<string, { tap_action?: Record<string, unknown>; hold_action?: Record<string, unknown> }>;
  /** Lamp buttons: a bare bulb with a soft shadow that glows when on (`icon`, default) or a bulb in a dark disc (`circle`). */
  lamp_style?: "icon" | "circle";
  /**
   * Entity types (domains) whose icons the card leaves out, e.g. `[light]` for no lamp
   * buttons, `[vacuum, lawn_mower]` for no robot labels: their buttons, notes and markers.
   * The house still shows their state (lit rooms, open windows) and room panels list them.
   */
  hide?: string[];
  /**
   * Entities gathered into badges in Home Assistant's style, e.g. a light per room under the
   * house: `{ type: light }`. Each entry: `type` or `entities`, `show` (`rooms`, `entities`,
   * `count`), `style` (`badges`, `icons`), `direction`, `levels`, and where: `top`/`left`/
   * `right`/`bottom` over the house, or without them in a strip below it.
   */
  summaries?: SummaryConfig[];
  /**
   * A search button (top right): finds rooms and what the house book knows (names, notes,
   * facts, tasks), goes to the floor and opens it. Shown when the house book has entries;
   * false hides it.
   */
  search?: boolean;
  /**
   * Home Assistant to-do lists whose open items show on the plan where they belong: an
   * item naming a linked entity (sensor.washer_state), a piece's or door's house-book name
   * or a room. A tap shows it; Done completes it in HA (todo.update_item).
   */
  todo?: string[];
  /** Home Assistant calendars whose coming events show on the plan the same way. */
  calendar?: string[];
  /** How many days ahead calendar events show (default 7). */
  calendar_days?: number;
  /**
   * Looks by state for any entity, without code: a pulsing `ring`, the piece's `color`, an
   * `icon` and a `text` (`{state:1} {unit}`) where it is, while `state` / `above` / `below` match.
   */
  rules?: StateRule[];
  /** Desktop: hovering a linked piece shows its name, state and when that changed (default true). */
  tooltips?: boolean;
  /** A short note of what a tap or a drag just did ("Kitchen lights off"); false hides it (default true). */
  feedback?: boolean;
  /** Hours after which a door or window contact that sent nothing counts as silent (default: only when unavailable). */
  sensor_timeout?: number;
  /** A tap on a room opens its panel with everything in its area (default true; false: no panel, a tap does nothing). */
  room_panel?: boolean;
  /** What a tap (left click) on a room does: opens its panel (default), goes close to it, shows only that room, or nothing. */
  room_tap?: RoomAction;
  /** What a long press or a right click on a room does (default: shows only that room, again: the house; nothing with `room_panel: false`). */
  room_hold?: RoomAction;
  /** Drag to turn, scroll/pinch to zoom, two fingers (or a trackpad scroll) to move, double-click to reset (default false: the view is locked). */
  interactive?: boolean;
  /** Dragging sideways turns the house the other way round, not along with the hand: with the mouse, by touch, or both (default none). */
  reverse_drag?: (typeof REVERSE_DRAG)[number];
  /**
   * The roof: `show` always, `hide` never, or a roof button for the viewer starting shown
   * (`toggle`) or hidden (`toggle_hidden`); the choice stays on that device. Default: as `view.roof` says.
   */
  roof?: "show" | "hide" | "toggle" | "toggle_hidden";
  /**
   * The rooms' labels (name, readings, a lights button): `show` (default), `hide` (a room
   * with an alert keeps its label), or `toggle`: a labels button for the viewer, the choice
   * staying on that device; until it is used, hidden on a narrow card (a phone, up to 640 px)
   * and shown on a wider one.
   */
  room_labels?: "show" | "hide" | "toggle";
  /**
   * Where the card's controls are (turning, walk, time travel, layers, roof, labels): a corner
   * (default `bottom_left`), past what else is there (the floors, the weather, the buttons).
   */
  controls_corner?: "top_left" | "top_right" | "bottom_left" | "bottom_right";
  /**
   * The buttons on the card, in groups: each at a `position` (a corner, or `below` the house), as a `layout`
   * (`row`, `column`, or `dropdown`: one button that opens the list), with its
   * `items`: `floors` (or `floors: [ground, overview]`), `rooms` (a tap opens the room's panel),
   * `modes` (3D, tilted, plan), `looks` (day, night…), `all_off`, `menu`, `walk`, `time_travel`, `layers`,
   * `roof`, `labels`, `turn`, entities like `buttons` has them, and buttons of your own that set a floor and
   * options of the card together (`{ name: Upstairs, level: first, look: blueprint }`), open a room or do any
   * action (`{ name: Clean, icon: mdi:broom, tap_action: { … } }`). What is listed is there and nothing else; without it, the options below and
   * `walk`, `menu`, `buttons`… put the buttons where they usually are.
   */
  controls?: ControlGroup[];
  /**
   * The mode and the look chosen with the `controls:` stay on that device (default false: they last until
   * the page reloads or the card goes back to its start view, then the card is as set here again).
   */
  remember?: boolean;
  /** The controls in rows (`horizontal`, default) or in columns (`vertical`, e.g. along a phone's edge). */
  controls_direction?: "horizontal" | "vertical";
  /** Show the energy overlay: solar on the roof, battery, grid and devices with their power flows. */
  energy?: boolean;
  /** Light the house from the real sun (HA's sun.sun) and dim it at night (default true). */
  sun?: boolean;
  /** How strong the daylight is (0.1–2.5, default 1): less lets lit rooms stand out more. */
  sun_brightness?: number;
  /** How strong lamps light their rooms (0.1–2.5, default 1). */
  lamp_brightness?: number;
  /**
   * `day` (lit by the sun), `night` (dark, glowing outlines; for wall tablets at night),
   * `auto` (night after sunset), `white` (a white model, only light and shade) or
   * `blueprint` (dark blue, glowing edges). Default `day`.
   */
  look?: "day" | "night" | "auto" | "white" | "blueprint";
  /** The night look's outline colour (CSS colour, default light blue). */
  accent?: string;
  /**
   * Turn to where something happens: these entities (a doorbell's event or binary sensor,
   * a washer's state, a door contact…) going active show their floor with a note, then
   * the card goes back. Nothing moves while someone uses the card.
   */
  follow?: string[];
  /** Also turn to leak, smoke and gas alarms (default false). */
  follow_alarms?: boolean;
  /** How long to stay there, in seconds (default 30). */
  follow_seconds?: number;
  /**
   * `low` for weak wall tablets (no shadows, plain colours, simple furniture, fewer frames),
   * `high`, or `auto` (default): low on devices with little memory or few cores. Applies when
   * the page loads.
   */
  quality?: "auto" | "high" | "low";
  /**
   * Tint room floors by a reading: `temperature` (blue cold … red hot), `humidity` (dry
   * yellow … damp blue) or `carbon_dioxide` (orange, red when stale). Comfortable rooms
   * keep their look. `signal`: how well the rooms' devices are received (Wi-Fi, Zigbee),
   * green to red; the weak ones and those that don't answer are marked where they stand.
   */
  heatmap?: "temperature" | "humidity" | "carbon_dioxide" | "pm25" | "signal";
  /**
   * Readings on each room's label (default `["temperature"]`; `[]` for none): `temperature`,
   * `humidity`, `carbon_dioxide`, `pm25`, `volatile_organic_compounds`. A dot shows a
   * reading's colour when it is outside the comfortable range.
   */
  values?: string[];
  /** Own colour steps per reading (they replace the defaults, for the labels and the heatmap). */
  thresholds?: Record<string, { value: number; color: string | null }[]>;
  /** Rooms with a lux sensor look as bright as it reads, and show it on their label (default false). */
  lux?: boolean;
  /** Mark rooms with someone in them (motion, occupancy, presence sensors; default true). Leak, smoke and gas alarms always show. */
  presence?: boolean;
  /**
   * `plan`: a drawn floor plan from straight above (dark walls, door swings); `tilted`: a
   * plan seen at an angle with low walls, looking into the rooms. Both show one floor at a
   * time. Default `3d`.
   */
  mode?: "3d" | "plan" | "tilted" | "side";
  /** The side view (mode: side): the way it looks at first (default: from the overview's angle). */
  side_look?: Side;
  /**
   * Plan: turned clockwise by these degrees (quarter turns), so a long house fills a wide screen; the 3D house
   * stays. `{ one: 90, all: 0 }`: one floor and all floors side by side each their own way.
   */
  plan_turn?: PlanTurn | { one?: PlanTurn; all?: PlanTurn };
  /** Plans: `all` starts with every floor at once, side by side (default: one floor); the floor buttons switch. */
  floors?: "one" | "all";
  /**
   * Only these rooms, with their walls, doors and windows and what stands in them: a card for
   * one room, or a few (room ids, `level/room` where two floors use one id, or area ids),
   * or a whole floor (its id, or Home Assistant's; `level/*` where a room is called the same). The
   * rest of the house is left out: not drawn, not listed, not switched by Everything off.
   * What single rooms' labels show goes with them: `- kitchen: { name: false, values: [humidity] }`;
   * as a map (`kitchen: { … }`, no dashes) the card shows every room.
   */
  rooms?: CardRooms;
  /** The floor shown first (level id); default: the whole house, or in plan mode the entrance floor. */
  level?: string;
  /** Wall tablets: seconds without a touch until the start view comes back (popup closed, camera reset). */
  idle_return?: number;
  /** Wall tablets: dim the card at night, `sun` (after sunset) or a time range like `22:00-06:00`. */
  night?: string;
  /** How bright the card is at night (0.1–1, default 0.4). */
  night_brightness?: number;
  /** Wall tablets: turn the house slowly while nobody uses the card (after `idle_return`, else a minute). */
  idle_orbit?: boolean;
  /** Show a clock in the top right corner. */
  clock?: boolean;
  /**
   * Buttons in the bottom right corner: scenes and scripts run, lights and switches
   * toggle, anything else shows its details; own `tap_action`/`hold_action` possible.
   * `level` shows a button only while that floor is picked.
   */
  buttons?: ShortcutButton[];
  /**
   * Warn about windows and doors open while it rains: a rain sensor (binary sensor) or a
   * weather entity (default: the first weather entity; `none` turns it off).
   */
  rain?: string;
  /** A binary sensor that is on during a power outage: the card shows a warning. */
  power_outage?: string;
  /** Notes above linked pieces: bins on pickup day, thirsty plants, post, time left (default true). */
  badges?: boolean;
  /** A weather entity: its condition and temperature in a corner, tap for the forecast. */
  weather?: string | boolean;
  /**
   * People in the room they are in: each `person` with a `room` sensor whose state is an
   * area's name or id (Bermuda, ESPresense…). Away people are not shown. `pet: true`: a pet
   * (its `person` may be any tracker; shown while home or on), drawn small, with a paw.
   */
  people?: { person: string; room: string; color?: string; pet?: boolean }[];
  /**
   * Other cards placed freely over the card's area: a Lovelace card config, where (CSS
   * lengths or percentages from the edges), how wide, in front of the house or behind it
   * (behind: decoration, taps go to the house), optionally only on some floors (`levels`,
   * `overview` for the whole house).
   */
  overlays?: CardOverlay[];
  /**
   * Layers the viewer can switch on the card (a layers button; the choice stays on that
   * device): `energy`, `heating`, `heatmap`, `values`, `presence`, `climate`. The card's options are
   * where they start.
   */
  layers?: Layer[];
  /** A button to walk through the house at eye level (keys, a touch stick, drag to look). */
  walk?: boolean;
  /** A button to replay the last day from Home Assistant's history (time travel). */
  time_travel?: boolean;
  /**
   * An *Everything off* button: the lights, fans and media of the floor shown (of the house in
   * the overview) switched off in one tap, with ten seconds to undo it.
   */
  all_off?: boolean;
  /**
   * A button opening one list of every light and every blind of the floor shown (or the whole
   * house), room by room, with *All off*, *Open all* and *Close all* (10 seconds to undo).
   */
  menu?: boolean;
  /** Today's sun path as an arc around the house, with sunrise and sunset (needs HA's location). */
  sun_path?: boolean;
  /** Rain, snow and fog around the house from that weather (default true). */
  weather_effects?: boolean;
  /**
   * A sensor of how deep the snow lies (cm, mm, m, in or ft, by its unit; cm if it names none),
   * e.g. from Open-Meteo, a ski resort's integration or a gauge in the garden: that much snow on
   * the roofs, the garden and what stands in it. `true`: the sensor the house names.
   */
  snow_depth?: string | boolean;
  /** Show underfloor heating loops glowing in the floor while they heat (default false). */
  heating?: boolean;
  /** `heatmap: signal` of one radio only, e.g. a Zigbee map (default: every device). */
  signal?: "wifi" | "zigbee" | "zwave" | "thread";
  /** `smooth`: the heatmap blends across the floors between the readings (`signal`'s default); `rooms` (default): one colour per room. */
  heatmap_style?: "rooms" | "smooth";
  /** A strip of what needs attention now (alarms, leaks, jammed locks, silent sensors, robots); a tap shows where (default false). */
  warnings?: boolean;
  /** Notes on humid rooms: air it (when the air outside, from `weather`, is drier) or a mould risk (default false). */
  climate_hints?: boolean;
}

/** Colours for people, in the order the card lists them. */
const PERSON_COLORS = ["#4f8cff", "#ff7a59", "#3fbf7f", "#c56cf0", "#f2b134", "#22b5c9"];

/** HA's weather conditions and their icons. */
const WEATHER_ICONS: Record<string, string> = {
  "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", exceptional: "mdi:alert-circle-outline", fog: "mdi:weather-fog", hail: "mdi:weather-hail",
  lightning: "mdi:weather-lightning", "lightning-rainy": "mdi:weather-lightning-rainy", partlycloudy: "mdi:weather-partly-cloudy", pouring: "mdi:weather-pouring",
  rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy", "snowy-rainy": "mdi:weather-snowy-rainy", sunny: "mdi:weather-sunny", windy: "mdi:weather-windy", "windy-variant": "mdi:weather-windy-variant",
};

/** Weather states that mean rain. */
const RAINY = ["rainy", "pouring", "lightning-rainy", "snowy-rainy", "hail"];

/** An icon for a button by the entity's domain. */
const shortcutIcon = (entity: string) =>
  ({ scene: "mdi:palette", script: "mdi:script-text-play", light: "mdi:lightbulb", switch: "mdi:toggle-switch", cover: "mdi:blinds", lock: "mdi:lock", button: "mdi:gesture-tap-button", media_player: "mdi:play-pause" })[entity.split(".")[0]] ?? "mdi:star";

/** What a viewer can switch on the card (see `layers`). */
export type Layer = "energy" | "heating" | "heatmap" | "values" | "presence" | "climate";

/** Another card placed on the house card (see `overlays`). */
/** Another card on the card: over the house from its edges, or without any in the strip below it. */
export interface CardOverlay {
  card: Record<string, unknown>;
  top?: string;
  left?: string;
  right?: string;
  bottom?: string;
  width?: string;
  layer?: "front" | "behind";
  levels?: string[];
}

/** What the homeslice.show action names: a place (one of them), a mode, a look. */
interface ShowMessage {
  area_id?: string;
  floor_id?: string;
  entity_id?: string;
  seconds?: number;
  /** homeslice.announce: what to show instead of the place's name. */
  message?: string;
  mode?: Mode;
  look?: LookName;
  /** Opens the room's panel there, too; or one of the card's `popups:`, by its name. */
  panel?: boolean;
  popup?: string;
  /** Draws only the room there, in all its parts, without the rest of the house. */
  isolate?: boolean;
  /** The homeslice.home action: back to the start view. */
  home?: boolean;
  /** Only the cards of these names (every one, if it isn't there). */
  card?: string[];
}

/** What a tap in another card asks of this one: what a button of one's own does, or one of these. */
type Asked = Preset & { isolate?: boolean; do?: "search" | "home" };

export interface ShortcutButton {
  entity: string;
  name?: string;
  icon?: string;
  level?: string;
  tap_action?: Record<string, unknown>;
  hold_action?: Record<string, unknown>;
  /** In `controls:`: buttons on this one. */
  buttons?: SmallButton[];
}

interface PlacedRoom {
  key: string;
  levelId: string;
  levelIndex: number;
  room: Room;
  point: Vec2;
  /** The room in all its parts on the card, the main one first (mostly just itself). */
  parts: PlacedRoom[];
  /** The part that has the name for the ones it touches (mostly itself). */
  named: PlacedRoom;
}

interface PlacedOpening {
  levelId: string;
  id: string;
  room: string;
  cover?: string;
  /** An outside venetian blind: its slats turn with the cover's tilt. */
  coverStyle?: "roller" | "venetian";
  contact?: string;
  /** A tilt sensor besides the contact: tilted can be told from open. */
  tilt?: string;
  lock?: string;
  blind?: string;
  /** Its middle on the plan and its top (for notes on it). */
  at: Vec2;
  top: number;
}

interface Label {
  key: string;
  levelIndex: number;
  x: number;
  y: number;
  name: string;
  /** What the label says: the name, the room's `display_name`, or null (the card shows none). */
  title: string | null;
  values: AreaValue[];
  lux: string | null;
  presence: boolean;
  alerts: string[];
  hasLights: boolean;
  on: boolean;
}

/** A piece of a room standing apart from its main part has the name too from this size on (m²): not a strip or a niche. */
const NAMED_PIECE = 4;

/** A `display_name` as it shows: an icon by its name (mdi:sofa), else the text itself. */
const nameOrIcon = (name: string) => (isIcon(name) ? html`<ha-icon icon=${name}></ha-icon>` : name);

/** A button of the card's `controls:`, on its own or a line of an open list. */
interface Choice {
  id: string;
  /** Its full name: in a list, in the tooltip, read out. */
  name: string;
  icon?: string;
  /** What its button says beside the icon (none: only the icon). */
  text?: string;
  /** What is shown now (a floor), or something switched on. */
  active?: boolean;
  /** Below the house: its floor, and whether that is the floor shown. */
  under?: { name: string; active: boolean };
  /** Small: whether a room is heating, its temperature. */
  state?: { text?: string; icon?: string; kind?: string; title?: string };
  /** A button for these lights, of the room with this key (or an entity's own, on its tile). */
  lights?: { entities: string[]; room?: string };
  /** A button for these blinds of the room. */
  blinds?: string[];
  /** What is wrong in the room: a leak, smoke, a window open in the rain (an icon), a reading out of its range (its colour). */
  alerts?: { icon?: string; color?: string; hard?: boolean; title: string }[];
  /** The room's thermostats, for a button. */
  heat?: { entities: string[]; room: string };
  /** The buttons on this one, where its item says which. */
  buttons?: SmallButton[];
  /** One of the buttons on another: small. */
  small?: boolean;
  /** It only holds its buttons: a tap on it does nothing. */
  idle?: boolean;
  /** What a tile says below the name: an entity's state. */
  says?: string;
  /** One of these is chosen: they can be one bar (`joined:`). */
  oneOf?: "modes" | "looks" | "floors";
  /** A room's button: what it shows, in this order. */
  parts?: ReturnType<typeof roomParts>;
  /** Something to switch, not to choose. */
  toggle?: boolean;
  /** Pressed again and again: an open list stays. */
  stay?: boolean;
  hovered?: boolean;
  title?: string;
  pick: () => void;
  hold?: () => void;
  hover?: (on: boolean) => void;
}

/** The label has more to say than the room's name. */
const hasReadings = (l: Label) => l.values.length > 0 || !!l.lux || l.presence || l.alerts.length > 0;

/** The power label of an energy item. */
interface EnergyLabel {
  key: string;
  kind: string;
  /** Where the label sits, and the marker it belongs to. */
  x: number;
  y: number;
  mx: number;
  my: number;
  /** `above`: just above its marker; `left`/`right`: a callout beside the house with a leader line. */
  place: "above" | "left" | "right";
  icon: string;
  name: string;
  text: string;
}

/** Robot status colours (the ring under the robot and its label). */
const ROBOT_COLORS: Record<RobotStatus, string> = {
  active: "#4caf50",
  returning: "#2196f3",
  paused: "#ffb300",
  error: "#e53935",
  docked: "#9e9e9e",
  idle: "#9e9e9e",
  unknown: "#9e9e9e",
};

/** Entity types whose count badge has a name of its own ("Lights"). */
const SUMMARY_TYPES = ["light", "switch", "fan", "cover", "lock", "binary_sensor", "sensor", "media_player", "climate"];

/** Whether the card's `hide` leaves out this entity's icons: by its domain, the part before the dot. */
export function hiddenEntity(hide: readonly string[] | undefined, entity: string): boolean {
  return !!hide?.length && hide.includes(entity.slice(0, entity.indexOf(".")));
}

/** Height of a label plus a gap, in CSS px. */
const LABEL_STEP = 48;

/**
 * Callouts for the whole-house view: labels in a column on either side of the house
 * (the side their marker is on), in the order of their markers from top to bottom, never
 * overlapping, each with a leader line to its marker.
 */
export function calloutLayout<T extends { mx: number; my: number }>(
  labels: T[],
  house: { left: number; right: number; top: number; bottom: number },
  size: { width: number; height: number },
): (T & { x: number; y: number; place: "left" | "right" })[] {
  const centre = (house.left + house.right) / 2;
  const out: (T & { x: number; y: number; place: "left" | "right" })[] = [];
  for (const side of ["left", "right"] as const) {
    const column = labels.filter((l) => (l.mx < centre) === (side === "left")).sort((a, b) => a.my - b.my);
    // just outside the house, but on the card
    const x = side === "left" ? Math.max(150, house.left - 16) : Math.min(size.width - 150, house.right + 16);
    const ys: number[] = [];
    for (const l of column) ys.push(Math.max(l.my, (ys[ys.length - 1] ?? -Infinity) + LABEL_STEP));
    // pushed off the bottom: move the column up as far as needed
    const over = (ys[ys.length - 1] ?? 0) - (size.height - LABEL_STEP / 2);
    if (over > 0) for (let i = 0; i < ys.length; i++) ys[i] = Math.max(LABEL_STEP / 2 + i * LABEL_STEP, ys[i] - over);
    column.forEach((l, i) => out.push({ ...l, x, y: ys[i], place: side }));
  }
  return out;
}

const ENERGY_ICONS: Record<string, string> = {
  solar: "mdi:solar-power-variant",
  battery: "mdi:home-battery",
  grid: "mdi:transmission-tower",
  inverter: "mdi:lightning-bolt",
  device: "mdi:power-plug",
};

/** A toggle for one lamp, shown on the focused level in rooms with several lights. */
interface LampButton {
  entity: string;
  /** What it switches: its light, and a lamp group's others. */
  entities: string[];
  x: number;
  y: number;
  name: string;
  on: boolean;
}

/** Something in a room with a house-book entry: a piece or a door/window, for the room's list. */
interface Described {
  name: string;
  info: InfoInput;
  entity?: string;
}

/** What the menu lists: lights, or blinds and other covers. */
type MenuKind = "light" | "cover";

interface Popup {
  key: string;
  /** What needs doing at a place without a house-book entry (its place key). */
  todo?: string;
  name: string;
  /** A room's areas. */
  areas?: string[];
  /** A media player's own panel instead of the area's cards. */
  media?: string;
  /** A piece's or door's house-book entry instead of the area's cards; `back`: the room it was opened from. */
  info?: { info: InfoInput; entity?: string; back?: string };
  /** A room's own house-book entry, and what in it has one (shown above its cards). */
  about?: { info?: InfoInput; items: Described[] };
  /** The menu of all lights or blinds: which, and of which floor (null: the whole house). */
  menu?: { kind: MenuKind; level: string | null };
  /** The list of devices by how well they are received. */
  signal?: boolean;
  /** How the card's `popups:` lay it out. */
  layout?: PopupLayout;
  sections: { title: string; cards: Record<string, unknown>[] }[];
}

interface CardHelpers {
  createCardElement(config: Record<string, unknown>): HTMLElement & { hass?: Hass };
}

declare global {
  interface Window {
    loadCardHelpers?: () => Promise<CardHelpers>;
  }
}

/** Card YAML uses HA's snake_case; the renderer uses camelCase. */
/** Makes sure a card type's element is defined before cards of that type are created. */
async function preloadCard(helpers: CardHelpers, type: string) {
  const tag = type.startsWith("custom:") ? type.slice("custom:".length) : `hui-${type}-card`;
  if (customElements.get(tag)) return;
  // creating a (never attached) card makes HA import the type
  if (!type.startsWith("custom:")) helpers.createCardElement({ type });
  await Promise.race([customElements.whenDefined(tag), new Promise((r) => setTimeout(r, 3000))]);
}

export class HomesliceCard extends LitElement {
  static override properties = {
    _issues: { state: true },
    _error: { state: true },
    _noHouse: { state: true },
    _loading: { state: true },
    _labels: { state: true },
    _lampButtons: { state: true },
    _dim: { state: true },
    _note: { state: true },
    _undo: { state: true },
    _tip: { state: true },
    _ruleMarks: { state: true },
    _event: { state: true },
    _only: { state: true },
    _energyLabels: { state: true },
    _robotLabels: { state: true },
    _dockAlerts: { state: true },
    _badges: { state: true },
    _openingBadges: { state: true },
    _sunTimes: { state: true },
    _replay: { state: true },
    _walking: { state: true },
    _layersOpen: { state: true },
    _openGroup: { state: true },
    _labelsChoice: { state: true },
    _narrow: { state: true },
    _people: { state: true },
    _summaries: { state: true },
    _search: { state: true },
    _attention: { state: true },
    _level: { state: true },
    _section: { state: true },
    _side: { state: true },
    _popup: { state: true },
    _hover: { state: true },
    _readout: { state: true },
    _night: { state: true },
    _clock: { state: true },
  };

  private _hass?: Hass;
  /** (`rooms`: only the ids; what the card says about single rooms is in `ownRooms`) */
  private config!: Omit<HomesliceCardConfig, "rooms"> & { rooms?: string[] };
  private ownRooms: Record<string, CardRoom> = {};
  private _issues: Issue[] = [];
  private _error = "";
  /** No house of that name yet: the card says where to draw one. */
  private _noHouse = false;
  private _loading = true;
  private _labels: Label[] = [];
  private _lampButtons: LampButton[] = [];
  /** What just happened, shown while the card turned to it. */
  private _event: string | null = null;
  /** The room drawn without the rest of the house (its main part's key), on request; the card still knows all of it. */
  private _only: string | null = null;
  /** The floor that was shown before that. */
  private cameFrom: string | null = null;
  private followed = new Map<string, string>();
  private pollTimer = 0;
  private polledOnce = false;
  private lastTouch = 0;
  private eventTimer = 0;
  /** The floor to go back to after an event (null: all floors). */
  private eventReturn: string | null | undefined = undefined;
  /** The brightness shown while dimming a lamp by dragging. */
  private _dim: { x: number; y: number; pct: number } | null = null;
  private _note: string | null = null;
  private _tip: { x: number; y: number; text: string; sub: string } | null = null;
  private _ruleMarks: { key: string; entity: string; x: number; y: number; ring: string | null; icon?: string; text: string }[] = [];
  private noteTimer = 0;
  /** What the last *Everything off* did, while it can still be undone. */
  private _undo: { text: string; run: () => Promise<void> } | null = null;
  private undoTimer = 0;
  private gesture: { id: number; x: number; y: number; across?: number; start: number; pct: number; entities: string[]; dimming: boolean; done: boolean; at: { x: number; y: number } } | null = null;
  private holdTimer = 0;
  private swallowClick = false;
  private holdFrom: { x: number; y: number } | null = null;
  private swipeFrom: { x: number; y: number; at: number } | null = null;
  /** The floor a plan showed before a section: shown again after it. */
  private sectionFrom: string | null = null;
  private _energyLabels: EnergyLabel[] = [];
  private _robotLabels: { key: string; entity: string; x: number; y: number; name: string; text: string; battery: number | null; color: string; icon: string }[] = [];
  /** Warnings at robots' docks: what each needs (water, bag, maintenance, errors). */
  private _dockAlerts: { key: string; entity: string; x: number; y: number; items: string[] }[] = [];
  private robotNeeds: string[][] = [];
  private robotReadings: RobotReading[] = [];
  /** HA's energy settings (for the overlay's default sensors), once loaded. */
  private energyPrefs: EnergyPrefs | null = null;
  private energyReadings: EnergyReading[] = [];
  private flowFrame = 0;
  private lastFlowFrame = 0;
  private visible = true;
  private intersection?: IntersectionObserver;
  /** Lamps of the whole house, placed for the current HA areas. */
  private lamps: PlacedLight[] = [];
  /** Entities of linked pieces that are not lights (TVs, fans, fires, curtains…). */
  private devices: string[] = [];
  private lampSignature = "";
  private walls = new Map<string, Wall[]>();
  /** The view options in use (from config.view). */
  private view: Partial<ViewOptions> = {};
  /** Focused level: the levels above it are lifted away. */
  private _level: string | null = null;
  /** The summaries on show and their badges (only redrawn when a badge changes). */
  private _summaries: { index: number; cfg: SummaryConfig; badges: SummaryBadge[] }[] = [];
  private summarySignature = "";
  /** HA's open to-do items by list and coming calendar events by calendar, as last heard; where they belong. */
  private todoItems = new Map<string, Item[]>();
  private calendarItems = new Map<string, Item[]>();
  private todoSubs = new Map<string, () => void>();
  private calendarSeen = new Map<string, string>();
  private calendarFetched = 0;
  private places: Place[] = [];
  private _attention = new Map<string, Item[]>();
  /** The search, while open: what is typed, what it finds and the result picked with the arrow keys. */
  private _search: { query: string; results: Found[]; active: number } | null = null;
  /** The section shown (all floors, cut along its line), if any. */
  private _section: string | null = null;
  /** The side view (every room at once, from the side) and the way it looks, if shown. */
  private _side: Side | null = null;
  private sideCache: { house: House; look: Side; drawing: SideDrawing } | null = null;
  private _popup: Popup | null = null;
  /** Level under the mouse (or under a hovered floor button). */
  private _hover: number | null = null;
  private hoverFrame = 0;
  /** Camera angle shown while turning, so good values can be copied into the config. */
  private _readout = "";
  private readoutTimer = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private dragDistance = 0;
  private pinch = 0;
  private dragged = false;
  private clickTimer = 0;
  private house?: House;
  private rooms: PlacedRoom[] = [];
  private openings: PlacedOpening[] = [];
  private stateSignature = "";
  private renderer?: HouseRenderer;
  private resizeObserver?: ResizeObserver;
  private belowStrip?: Element;
  private loadedFor?: string;
  private frame = 0;
  private transitioning = false;
  private popupCards: (HTMLElement & { hass?: Hass })[] = [];
  private unsubscribe?: () => Promise<void> | void;
  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this._openGroup !== null) this.closeGroup(true);
    else if (e.key === "Escape" && this._popup) this.closePopup();
    else if (e.key === "Escape" && this._walking) void this.stopWalk();
  };

  setConfig(config: HomesliceCardConfig) {
    const previous = this.config as typeof this.config | undefined;
    const before = this.ownRooms;
    // the viewer's choice of a radio, of a plan's floors, lasts until the card's own changes
    if (this.baseConfig.signal !== config.signal) this.pickedRadio = undefined;
    if (this.baseConfig.mode !== config.mode || this.baseConfig.floors !== config.floors) this._planAll = null;
    if (this.baseConfig.level !== config.level) this.wholeHouse = false;
    this.baseConfig = config;
    const labels = config.room_labels;
    config = withControls(config);
    // (the mode and the look this device chose, over the card's)
    config = { ...config, ...this.shownChoices(config), ...this.asked, ...this.askedAwhile };
    const { only, own } = cardRooms(config.rooms);
    this.ownRooms = own;
    // the viewer's own layer choices (this device) over the card's, and the floors chosen on a plan
    this.config = { house: "home", ...config, ...this.layerChoices(config), rooms: only, ...(config.mode === "plan" && this._planAll !== null ? { floors: this._planAll ? ("all" as const) : undefined } : {}) };
    clearInterval(this.kioskTimer);
    this.kioskTimer = this.isConnected && this.kiosk ? window.setInterval(this.kioskTick, 1000) : 0;
    if (!this.kiosk) this._night = false;
    this.view = viewOptions(config.view);
    // (the side view is a look of its own, below)
    this._side = null;
    // the overlay puts solar panels on the roof, so it shows the roof unless told not to
    if (config.energy && config.view?.roof === undefined) this.view.roof = true;
    if (config.roof === "show" || config.roof === "hide") this.view.roof = config.roof === "show";
    else if (config.roof === "toggle" || config.roof === "toggle_hidden") this.view.roof = this.savedRoof() ?? config.roof === "toggle";
    // (no roof over some rooms of a house: it would hide them)
    if (only) this.view.roof = false;
    // (a labels button of the `controls:` starts from what the card says)
    this._labelsChoice = config.room_labels === "toggle" ? (this.savedLabels() ?? (labels === "show" ? true : labels === "hide" ? false : null)) : null;
    // weak devices: simple furniture unless the card asks for detailed
    if (this.quality === "low" && config.view?.furniture === undefined) this.view.furniture = "simple";
    if (config.mode === "plan") {
      // a floor plan: straight from above, north up unless turned, no perspective; no roof over it
      const turn = planTurn(config.plan_turn, this.config.floors === "all" ? "all" : "one");
      const azimuth = (540 - turn) % 360;
      this.view.focus = { azimuth, elevation: 90, projection: "isometric" };
      this.view.levels = {};
      this.view.roof = false;
      this.view.plan = true;
      if (this.config.floors === "all") {
        // every floor at once, next to each other, from straight above
        this.view.sideBySide = true;
        Object.assign(this.view, this.view.focus);
      }
    } else if (config.mode === "side") {
      // the side view: a 2D drawing of every room at once, looking from the overview's side (or as set)
      const a = ((((config.view?.azimuth ?? this.view.azimuth ?? 0) % 360) + 360) % 360) as number;
      this._side = config.side_look ?? (["south", "west", "north", "east"] as Side[])[Math.round(a / 90) % 4];
      this.applySavedViews();
      // its labels at once, where the drawing has the rooms
      if (this.house) this.updateComplete.then(() => this.placeLabels());
    } else if (config.mode === "tilted") {
      // a plan at an angle: walls cut low so every room is seen into
      this.view.focus = { azimuth: 180, elevation: 52, projection: "isometric", ...config.view?.focus };
      this.view.levels = {};
      this.view.roof = false;
      this.view.lowWalls = 1.1;
      this.applySavedViews();
    } else this.applySavedViews();
    this.loadedFor = undefined;
    // a changed look or what the rooms show applies at once (a new house is drawn by load())
    const visual = ["look", "accent", "heatmap", "values", "thresholds", "lux", "presence", "heating", "badges", "climate_hints", "heatmap_style", "signal", "rules", "hide", "summaries"] as const;
    if (this.renderer && this.house && this.hass && (JSON.stringify(before) !== JSON.stringify(own) || visual.some((k) => JSON.stringify(previous?.[k]) !== JSON.stringify(config[k])))) {
      this.stateSignature = "";
      this.syncStates();
      this.scheduleDraw();
    }
  }

  /** The quality to draw with: the card's, or for `auto` what the device can do. */
  private get quality(): "high" | "low" {
    const q = this.config.quality ?? "auto";
    if (q !== "auto") return q;
    const nav = navigator as Navigator & { deviceMemory?: number };
    return (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) || (navigator.hardwareConcurrency || 8) <= 2 ? "low" : "high";
  }

  // ----- views: buttons to turn, and a start view saved on this device -----

  // ----- layers the viewer switches -----

  private baseConfig: HomesliceCardConfig = { type: "" };
  private _layersOpen = false;
  /** The dropdown of the `controls:` that is open (its place in the list). */
  private _openGroup: number | null = null;

  private layersKey(config: HomesliceCardConfig = this.config) {
    return `homeslice-layers:${config.house ?? "home"}`;
  }

  /** What this device chose for the layers the card offers (nothing else is overridden). */
  /**
   * What was chosen with the `controls:` (a mode, a look, a button of one's own), with `remember` on this
   * device. Per mode and look of the card itself: another card of the house has its own, and a card
   * changed to start with something else does.
   */
  private shownKey(config: HomesliceCardConfig) {
    return `homeslice-shown:${config.house ?? "home"}:${config.mode ?? "3d"}:${config.look ?? "day"}`;
  }

  private shownChoices(config: HomesliceCardConfig): Shown {
    return config.controls ? offeredChoices(config, this.kept(this.shownKey(config), config.remember)) : {};
  }

  /** Choices kept on this `device`; else (or where nothing can be kept: private mode) until the page reloads. */
  private kept(key: string, device = true): Partial<HomesliceCardConfig> {
    try {
      return JSON.parse((device ? localStorage.getItem(key) : null) ?? this.keptHere.get(key) ?? "{}") as Partial<HomesliceCardConfig>;
    } catch {
      return JSON.parse(this.keptHere.get(key) ?? "{}") as Partial<HomesliceCardConfig>;
    }
  }

  /** Adds to them; undefined: no choice any more. */
  private keep(key: string, patch: Partial<HomesliceCardConfig>, device = true) {
    const next = JSON.stringify({ ...this.kept(key, device), ...patch });
    this.keptHere.set(key, next);
    try {
      if (device) localStorage.setItem(key, next);
    } catch {
      // private mode
    }
  }

  private keptHere = new Map<string, string>();
  /** The floor a plan started on by itself: back in 3D, the whole house shows again. */
  private startedOn: string | null = null;
  /** The room of the floor shown the camera is close to (homeslice.show, `follow`); null: all of the floor. */
  private closeTo: string | null = null;
  /** The viewer asked for the whole house, over the card's `level`. */
  private wholeHouse = false;

  /** What actions asked for: another card's tap until something else is chosen, homeslice.show for a while. Never remembered. */
  private asked: Shown = {};
  private askedAwhile: Shown = {};

  /** Something else was chosen for these options: what was asked for them no longer counts. */
  private forget(keys: string[]) {
    const rest = (shown: Shown) => Object.fromEntries(Object.entries(shown).filter(([k]) => !keys.includes(k))) as Shown;
    this.asked = rest(this.asked);
    this.askedAwhile = rest(this.askedAwhile);
  }

  /** Shows the card with these options (undefined: as the card says), and a floor (null: the whole house). */
  private choose(patch: Shown, level?: string | null) {
    this.keep(this.shownKey(this.baseConfig), patch, !!this.baseConfig.remember);
    this.forget(Object.keys(patch));
    // (the last choice counts, here or in the layers)
    this.keep(this.layersKey(), Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])));
    this.reshape(level);
  }

  /**
   * A tap in another card, `fire-dom-event` with `homeslice:`, which comes up from it as `ll-custom`: from a card on this one for this
   * one only, from elsewhere on the page (it gets to the window) for every house there.
   */
  private onAction = async (e: Event) => {
    const wanted = (e as CustomEvent<{ homeslice?: Asked } | null>).detail?.homeslice;
    if (!wanted) return;
    // (a tap beside the card is someone using it, too)
    if (e.currentTarget === window) this.onTouch(e);
    else e.stopPropagation();
    if (!this.house) return;
    if (wanted.room !== undefined) {
      const room = this.rooms.find((r) => isRoom({ id: r.levelId }, r.room, wanted.room!));
      return room && (wanted.isolate ? this.toggleOnly(room) : this.openPopup(room.key));
    }
    if (wanted.popup !== undefined) return this.openCards(wanted.popup);
    if (wanted.do === "home") return this.goHome();
    if (wanted.do === "search") {
      this.closePopup();
      return this.openSearch();
    }
    const level = this.levelNamed(wanted.level);
    if (level === false) return;
    const patch = shownOf(wanted);
    this.closePopup();
    if (this._walking) await this.stopWalk();
    this.forget(Object.keys(patch));
    this.asked = { ...this.asked, ...patch };
    this.keep(this.layersKey(), Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])));
    this.reshape(level);
  };

  /** A button's floor: null for the whole house, false for one this card doesn't show. */
  private levelNamed(id: string | undefined): string | null | undefined | false {
    if (id === undefined) return undefined;
    if (id === "overview") return null;
    return !!this.house && this.floorsOf(this.house).some((l) => l.id === id) && id;
  }

  /** Draws the card as its options are now, at a floor (null: the whole house; undefined: the one shown), close to a room of it. */
  private reshape(level?: string | null, room: string | null = null) {
    const before = this.config;
    this.setConfig(this.baseConfig);
    const mode = this.config.mode !== before.mode;
    if (!mode && this.config.energy === before.energy) {
      // only another look or tint: the house stays as it is built, and turns to the floor
      this.loadedFor = this.config.house;
      this.stateSignature = "";
      this.syncStates();
      this.scheduleDraw();
      if (level !== undefined && (level !== this._level || room !== this.closeTo || this._section || this._only)) this.goToFloor(level, room);
      return;
    }
    if (mode) {
      this._planAll = null;
      if (this._section) {
        this._section = null;
        void this.renderer?.setSection(null, false);
      }
      // (from one plan to another it is still the floor nobody picked)
      if (!this.plan) {
        if (level === undefined && this.startedOn && this._level === this.startedOn) level = null;
        this.startedOn = null;
      }
    }
    if (level !== undefined) {
      this.startedOn = null;
      this._level = level;
      this.closeTo = room;
      this._only = null;
      this.wholeHouse = level === null;
      if (level === null && this.config.mode === "plan") {
        this._planAll = true;
        this.setConfig(this.baseConfig);
      }
    }
    this.hass = this.hass;
  }

  /** The floor buttons' way: a plan shows one floor or all side by side, the house in 3D turns to it. */
  private goToFloor(id: string | null, room: string | null = null) {
    if (this.config.mode === "plan") this.planFloors(id, room);
    else void this.selectLevel(id, room);
  }

  private layerChoices(config: HomesliceCardConfig): Partial<HomesliceCardConfig> {
    const offered = config.layers ?? [];
    if (!offered.length) return {};
    // (the climate layer is the climate_hints option)
    const keys: string[] = offered.map((l) => (l === "climate" ? "climate_hints" : l));
    return Object.fromEntries(Object.entries(this.kept(this.layersKey(config))).filter(([k]) => keys.includes(k))) as Partial<HomesliceCardConfig>;
  }

  private setLayer(patch: Partial<HomesliceCardConfig>) {
    this.keep(this.layersKey(), patch);
    this.forget(Object.keys(patch));
    this.keep(this.shownKey(this.baseConfig), Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])), !!this.baseConfig.remember);
    const view = JSON.stringify(this.config.view);
    this.setConfig(this.baseConfig);
    // the energy overlay changes what is built: build again; the rest only redraws
    if ("energy" in patch || JSON.stringify(this.config.view) !== view) {
      this.loadedFor = undefined;
      this.hass = this.hass;
    } else {
      this.stateSignature = "";
      this.syncStates();
      this.placeLabels();
    }
    this.requestUpdate();
  }

  private renderLayers() {
    const offered = this.config.layers ?? [];
    if (!offered.length) return nothing;
    const c = this.config;
    const check = (layer: Layer, on: boolean, patch: (on: boolean) => Partial<HomesliceCardConfig>) =>
      offered.includes(layer)
        ? html`<label><input type="checkbox" .checked=${on} @change=${(e: Event) => this.setLayer(patch((e.target as HTMLInputElement).checked))} />${this.t(`card.layer_${layer}`)}</label>`
        : nothing;
    return this._layersOpen
        ? html`<div class="layers" role="group" aria-label=${this.t("card.layers")}>
            ${check("energy", !!c.energy, (on) => ({ energy: on }))}
            ${check("heating", !!c.heating, (on) => ({ heating: on }))}
            ${check("values", (c.values ?? ["temperature"]).length > 1, (on) => ({ values: on ? ["temperature", "humidity", "carbon_dioxide"] : ["temperature"] }))}
            ${check("presence", c.presence !== false, (on) => ({ presence: on }))}
            ${check("climate", !!c.climate_hints, (on) => ({ climate_hints: on }))}
            ${offered.includes("heatmap")
              ? html`<label
                  >${this.t("card.layer_heatmap")}
                  <select @change=${(e: Event) => this.setLayer({ heatmap: ((e.target as HTMLSelectElement).value || undefined) as HomesliceCardConfig["heatmap"] })}>
                    ${HEATMAPS.map((h) => html`<option value=${h} ?selected=${(c.heatmap ?? "") === h}>${this.t(`cardeditor.heatmap_${h || "none"}`)}</option>`)}
                  </select>
                </label>
                ${c.heatmap === "signal" && this.radios.length > 1
                  ? html`<label
                      >${this.t("card.signal_radio")}
                      <select data-radio-layer @change=${(e: Event) => this.pickRadio(((e.target as HTMLSelectElement).value || null) as SignalKind | null)}>
                        <option value="" ?selected=${!this.radio}>${this.t("card.signal_all")}</option>
                        ${this.radios.map((k) => html`<option value=${k} ?selected=${this.radio === k}>${this.radioName(k)}</option>`)}
                      </select>
                    </label>`
                  : nothing}`
              : nothing}
          </div>`
        : nothing;
  }

  /**
   * The controls, together in one corner: the tools (time travel, walk, layers, roof, labels)
   * in one row or column, the camera's buttons in the next, nearest the edge.
   */
  private renderControls() {
    if (this._walking) return nothing;
    if (this.config.controls) return this.renderGroups();
    const c = this.config;
    const tools = [
      c.time_travel && !this._replay ? html`<button class="time-travel-open" title=${this.t("card.time_travel")} @click=${() => this.openTimeTravel()}><ha-icon icon="mdi:history"></ha-icon></button>` : nothing,
      c.all_off && this.house && !this._replay ? html`<button class="all-off" title=${this.t("card.all_off")} @click=${() => this.allOffNow()}><ha-icon icon="mdi:power"></ha-icon></button>` : nothing,
      c.menu && this.house && !this._replay ? html`<button class="menu-open" title=${this.t("card.menu")} aria-label=${this.t("card.menu")} @click=${() => this.openMenu()}><ha-icon icon="mdi:tune-variant"></ha-icon></button>` : nothing,
      c.walk && this.house ? html`<button class="walk-open" title=${this.t("card.walk")} @click=${() => this.startWalk()}><ha-icon icon="mdi:walk"></ha-icon></button>` : nothing,
      c.layers?.length
        ? html`<button class="layers-open" title=${this.t("card.layers")} aria-expanded=${this._layersOpen} @click=${() => (this._layersOpen = !this._layersOpen)}><ha-icon icon="mdi:layers-outline"></ha-icon></button>`
        : nothing,
      this.renderRoofToggle(),
      this.renderLabelsToggle(),
    ];
    const views = this._side
      ? html`<div class="views">
          <button data-side-turn="left" title=${this.t("card.view_left")} @click=${() => this.turnSide(-1)}><ha-icon icon="mdi:rotate-left"></ha-icon></button>
          <button data-side-turn="right" title=${this.t("card.view_right")} @click=${() => this.turnSide(1)}><ha-icon icon="mdi:rotate-right"></ha-icon></button>
        </div>`
      : this.turnable
      ? html`<div class="views">
          <button title=${this.t("card.view_left")} @click=${() => this.turnView(-90)}><ha-icon icon="mdi:rotate-left"></ha-icon></button>
          <button title=${this.t("card.view_top")} @click=${() => this.turnView(null, 89)}><ha-icon icon="mdi:arrow-collapse-down"></ha-icon></button>
          <button title=${this.t("card.view_tilt")} @click=${() => this.turnView(null, 35)}><ha-icon icon="mdi:angle-acute"></ha-icon></button>
          <button title=${this.t("card.view_right")} @click=${() => this.turnView(90)}><ha-icon icon="mdi:rotate-right"></ha-icon></button>
          <button title=${this.t("card.view_save")} @click=${() => this.saveView()}><ha-icon icon="mdi:pin-outline"></ha-icon></button>
        </div>`
      : nothing;
    const corner = c.controls_corner ?? "bottom_left";
    return html`<div data-corner=${corner} class="controls ${corner.replace("_", "-")} ${c.controls_direction === "vertical" ? "vertical" : "horizontal"}"><div class="tools">${tools}</div>${views}${this.renderLayers()}</div>`;
  }

  /** The camera turns (the turning buttons): an interactive card in 3D. A plan, of one floor or all, stays north up. */
  private get turnable() {
    return this.interactive && this.config.mode !== "plan" && this.config.mode !== "tilted";
  }

  /** The controls, each in its corner; one corner after the other, so that they go past each other too. */
  private placeControls() {
    const boxes = [...this.renderRoot.querySelectorAll<HTMLElement>(".controls[data-corner]")];
    boxes.forEach((box, i) => this.placeInCorner(box, box.dataset.corner!, boxes.slice(0, i)));
  }

  /**
   * A corner may hold other things (the floors, the weather and the clock, the buttons,
   * summaries and cards placed over the house): the controls go past them.
   */
  private placeInCorner(box: HTMLElement, corner: string, placed: HTMLElement[]) {
    const wrap = this.renderRoot.querySelector<HTMLElement>(".wrap");
    if (!wrap) return;
    const top = corner.startsWith("top");
    const left = corner.endsWith("left");
    const w = wrap.getBoundingClientRect();
    // (as wide as its groups are: lines that wrapped would take the whole card)
    box.style.width = "";
    const groups = [...box.querySelectorAll(".group")].map((g) => g.getBoundingClientRect());
    if (groups.length) box.style.width = `${Math.ceil(Math.max(...groups.map((g) => g.right)) - Math.min(...groups.map((g) => g.left)))}px`;
    const width = box.getBoundingClientRect().width;
    let edge = 12;
    const others = this.renderRoot.querySelectorAll<HTMLElement>("nav.levels, .clock, .weather, .search-open, .search, .shortcuts, .readout, .wrap > .summary, .card-overlay:not(.below)");
    for (const el of [...others, ...placed]) {
      const r = el.getBoundingClientRect();
      if (!r.height || !r.width) continue;
      // in the controls' corner: across where they are, in the half of the card nearest its edge
      const across = left ? r.left < w.left + 12 + width : r.right > w.right - 12 - width;
      const near = top ? r.top < w.top + w.height / 2 : r.bottom > w.bottom - w.height / 2;
      if (across && near) edge = Math.max(edge, Math.round(top ? r.bottom - w.top + 8 : w.bottom - r.top + 8));
    }
    box.style.top = top ? `${edge}px` : "";
    box.style.bottom = top ? "" : `${edge}px`;
    // an open list stays on the card, wherever its button is
    const list = box.querySelector<HTMLElement>(".list");
    if (list) {
      list.style.translate = "";
      const l = list.getBoundingClientRect();
      const by = Math.min(0, w.right - 8 - l.right) + Math.max(0, w.left + 8 - l.left);
      if (by) list.style.translate = `${Math.round(by)}px`;
    }
    // how tall a list opening from it can be
    box.style.setProperty("--room", `${Math.max(100, Math.round(w.height - edge - box.offsetHeight - 14))}px`);
  }

  private get viewKey() {
    // (a card of some rooms has a start view of its own)
    return [`homeslice-view:${this.config.house ?? "home"}`, ...(this.config.rooms ?? [])].join(":");
  }

  private savedViews(): { all?: { azimuth: number; elevation: number }; levels?: Record<string, { azimuth: number; elevation: number }> } {
    try {
      return JSON.parse(localStorage.getItem(this.viewKey) ?? "{}") ?? {};
    } catch {
      return {};
    }
  }

  /** A start view saved on this device wins over the card's (a wall tablet keeps its own). */
  private applySavedViews() {
    const saved = this.savedViews();
    if (saved.all) Object.assign(this.view, saved.all);
    if (saved.levels) this.view.levels = { ...this.view.levels, ...saved.levels };
  }

  private async turnView(dAzimuth: number | null, elevation?: number) {
    if (!this.renderer || this.transitioning) return;
    const o = this.renderer.orientation;
    // a quarter turn keeps the angle to the walls (an overview from a corner stays one)
    this.clearLabels();
    await this.renderer.turnTo(o.azimuth + (dAzimuth ?? 0), elevation ?? o.elevation);
    this.placeLabels();
    this.afterCameraMove();
  }

  private saveView() {
    if (!this.renderer) return;
    const o = this.renderer.keepView();
    const saved = this.savedViews();
    if (this._level) saved.levels = { ...saved.levels, [this._level]: o };
    else saved.all = o;
    try {
      localStorage.setItem(this.viewKey, JSON.stringify(saved));
    } catch {
      // no storage (private window): kept until the page reloads
    }
    this._readout = this.t("card.view_saved");
    clearTimeout(this.readoutTimer);
    this.readoutTimer = window.setTimeout(() => (this._readout = ""), 2500);
  }

  static getConfigElement() {
    return document.createElement("homeslice-card-editor");
  }

  static getStubConfig() {
    return { house: "home", view: { azimuth: 250, elevation: 38 }, menu: true };
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return { columns: "full", rows: "auto" };
  }

  private t(key: StringKey, vars?: Record<string, string | number>) {
    return localize(this.hass?.locale?.language, key, vars);
  }

  get hass(): Hass | undefined {
    return this._hass;
  }

  /**
   * HA sets `hass` several times a second. It is deliberately not a reactive property:
   * the card loads once, then only redraws when one of its own entities changes.
   */
  set hass(hass: Hass | undefined) {
    this._hass = hass;
    signPhotosWith(hass);
    void loadLanguage(hass?.locale?.language).then((loaded) => {
      if (!loaded) return;
      this.requestUpdate();
      this.scheduleDraw();
    });
    if (!hass || !this.config) return;
    for (const c of this.popupCards) c.hass = hass;
    if (this._popup?.media || this._popup?.menu || this._popup?.signal) this.requestUpdate();
    for (const c of this.overlayCards.values()) c.hass = hass;
    if (this.loadedFor !== this.config.house) {
      this.loadedFor = this.config.house;
      void this.load();
    } else {
      this.syncStates();
      this.updateSummaries();
    }
    this.syncLists();
  }

  protected override updated(changed: PropertyValues) {
    if (changed.has("_popup")) {
      void this.fillPopup();
      // the keyboard goes into the panel, and back to where it was
      const was = this.previewed === null ? (changed.get("_popup") as Popup | null | undefined) : null;
      const active = (this.renderRoot as ShadowRoot).activeElement as HTMLElement | null;
      if (this._popup && !was) this.focusBefore = active;
      // (also when one panel follows another and what had the focus is gone with the first)
      // (not beside its editor: someone types there)
      if (this._popup && this.previewed === null && !active?.closest(".popup")) this.focusPopup();
      // (opened from the search, which has closed: its button)
      else if (!this._popup && was) (this.focusBefore?.isConnected ? this.focusBefore : this.renderRoot.querySelector<HTMLElement>(".search-open"))?.focus();
    }
    this.placeControls();
    // the strip below the house came or went: watched for its height (summaries change, cards
    // in it finish drawing), the house makes room for it
    const strip = this.renderRoot.querySelector(".summaries-below") ?? undefined;
    if (strip !== this.belowStrip) {
      if (this.belowStrip) this.resizeObserver?.unobserve(this.belowStrip);
      this.belowStrip = strip;
      if (strip) this.resizeObserver?.observe(strip);
      this.scheduleDraw();
    }
    if (this.config.overlays?.length) void this.fillOverlays();
  }

  override connectedCallback() {
    super.connectedCallback();
    window.addEventListener("keydown", this.onKey);
    // someone using the card: events don't move it for a while
    this.addEventListener("pointerdown", this.onTouch, { capture: true });
    this.addEventListener("ll-custom", this.onAction);
    window.addEventListener("ll-custom", this.onAction);
    if (this.config && this.kiosk) {
      this.kioskTick();
      this.kioskTimer = window.setInterval(this.kioskTick, 1000);
    }
    this.resizeObserver = new ResizeObserver(() => this.scheduleDraw());
    this.updateComplete.then(() => {
      const wrap = this.renderRoot.querySelector(".wrap");
      if (wrap) this.resizeObserver?.observe(wrap);
      // animate energy flows only while the card can be seen
      this.intersection = new IntersectionObserver((entries) => {
        this.visible = entries.some((e) => e.isIntersecting);
        this.animateFlows();
      });
      if (wrap) this.intersection.observe(wrap);
    });
    document.addEventListener("visibilitychange", this.onVisibility);
    // what counts down without its state changing (an appliance done at 14:05) moves on each minute
    this.minuteTimer = window.setInterval(() => {
      this.syncStates();
      this.newDay();
    }, 60000);
  }

  /** Trees, bushes and beds follow the date: on a card left open the house is built again each day (not under a walk or a replay). */
  private newDay() {
    if (!this.renderer || this._walking || this._replay || this.renderer.calendar.now.toDateString() === new Date().toDateString()) return;
    this.loadedFor = undefined;
    this.hass = this.hass;
  }

  private minuteTimer = 0;

  override disconnectedCallback() {
    super.disconnectedCallback();
    for (const unsub of this.todoSubs.values()) unsub();
    this.todoSubs.clear();
    this.todoItems.clear();
    window.removeEventListener("keydown", this.onKey);
    this.removeEventListener("pointerdown", this.onTouch, { capture: true });
    this.removeEventListener("ll-custom", this.onAction);
    window.removeEventListener("ll-custom", this.onAction);
    clearInterval(this.kioskTimer);
    this.kioskTimer = 0;
    clearInterval(this.minuteTimer);
    clearInterval(this.replayTimer);
    void this.unsubscribeShow?.();
    this.unsubscribeShow = undefined;
    clearInterval(this.orbitTimer);
    this.orbitTimer = 0;
    clearTimeout(this.eventTimer);
    clearInterval(this.pollTimer);
    this.pollTimer = 0;
    this.resizeObserver?.disconnect();
    this.intersection?.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.flowFrame);
    this.renderer?.dispose();
    this.renderer = undefined;
    this.loadedFor = undefined;
    this.stateSignature = "";
    void this.unsubscribe?.();
    this.unsubscribe = undefined;
    // (its timer is gone: what homeslice.show showed for a while is over)
    this._event = null;
    this.eventReturn = undefined;
    if (Object.keys(this.askedAwhile).length) {
      this.askedAwhile = {};
      this.setConfig(this.baseConfig);
    }
  }

  // ----- loading -----

  /** Subscribes to the house, so saved changes show up at once (falls back to one fetch). */
  private async load() {
    this._loading = true;
    this._error = "";
    void this.unsubscribe?.();
    this.unsubscribe = undefined;
    const house = this.config.house;
    try {
      if (this.hass!.connection?.subscribeMessage) {
        this.unsubscribe = await this.hass!.connection.subscribeMessage<{ model: unknown }>(
          (msg) => void this.applyModel(msg.model),
          { type: "homeslice/subscribe", house },
        );
        // the homeslice.show action (Assist: "show the living room"): fly there
        void this.unsubscribeShow?.();
        this.unsubscribeShow = await this.hass!.connection.subscribeMessage<ShowMessage>((m) => void this.showAsked(m), { type: "homeslice/show/subscribe" }).catch(() => undefined);
      } else {
        await this.applyModel(await this.hass!.callWS<unknown>({ type: "homeslice/model", house }));
      }
    } catch (e) {
      this._error = this.t("card.load_failed", { message: (e as { message?: string }).message ?? String(e) });
      this._loading = false;
    }
  }

  private async applyModel(raw: unknown) {
    this._loading = false;
    if (raw === null || raw === undefined) {
      this._noHouse = true;
      return;
    }
    this._noHouse = false;
    this._error = "";
    const { house, issues } = expandHouse(raw);
    const walls = new Map<string, Wall[]>();
    if (house) for (const level of house.levels) walls.set(level.id, deriveWalls(level, house.walls, issues));
    issues.push(...unknownControls(this.config).map((x) => ({ severity: "warning" as const, path: "controls", message: `There is no control "${x}".` })));
    this._issues = issues;
    if (!house) return;
    // (a lamp placed in a room the card leaves out isn't one of its area's rooms shown)
    this.listed = listedLights(house);
    const unknown = Object.keys(this.ownRooms).filter((id) => !this.config.rooms?.includes(id) && !house.levels.some((l) => l.rooms.some((r) => id === r.id || id === `${l.id}/${r.id}`)));
    unknown.push(...roomsNamed(this.config).filter((id) => !house.levels.some((l) => l.rooms.some((r) => isRoom(l, r, id)))));
    const noRoom = (ids: string[]) => ids.map((id) => ({ severity: "warning" as const, path: "rooms", message: `This house has no room "${id}".` }));
    if (!this.config.rooms?.length) {
      this._issues = [...issues, ...noRoom(unknown)];
      return this.show(house, walls);
    }
    const some = onlyRooms(house, walls, this.config.rooms);
    if (some.missing.length === this.config.rooms.length) this._error = this.t("card.no_rooms", { rooms: some.missing.join(", ") });
    else {
      this._issues = [...issues, ...noRoom(some.missing)];
      await this.show(some.house, some.walls);
    }
  }

  /** The lights placed anywhere in the house (the rooms a card leaves out too). */
  private listed = new Set<string>();

  /** The floors to choose from: a roof level only while the card shows the roof, none without a room the card shows. */
  private floorsOf(house: House | undefined) {
    return (house?.levels ?? []).filter((l) => (l.kind !== "roof" || this.view.roof) && (!this.config.rooms?.length || l.rooms.length));
  }

  private async show(house: House, walls: Map<string, Wall[]>) {
    await this.updateComplete;
    const canvas = this.renderRoot.querySelector("canvas");
    if (!canvas) return;
    if (!this.renderer) {
      try {
        this.renderer = new HouseRenderer(canvas, { quality: this.quality });
        // (pieces are built a moment after the states are shown: a fan already on turns from then on)
        this.renderer.onChange = () => {
          this.animateFlows();
          this.scheduleDraw();
        };
      } catch {
        this._error = this.t("card.no_webgl");
        return;
      }
    }
    // the trees as they are today, in this hemisphere
    this.renderer.calendar = { now: new Date(), south: (this._hass?.config?.latitude ?? 0) < 0 };
    if (this.view.showOutdoor === false) house = clearedOutdoors(house);
    this.house = house;
    // what needs doing: placed again on the new house
    this.updateAttention();
    this.walls = walls;
    this.lampSignature = "";
    this.rooms = house.levels.flatMap((level) =>
      level.rooms
        .filter((room) => room.kind !== "void" && (room.kind !== "outdoor" || this.view.showOutdoor !== false))
        .map((room) => ({ key: `${level.id}/${room.id}`, levelId: level.id, levelIndex: level.index, room, point: labelPoint(room.polygon) }) as PlacedRoom),
    );
    const whole = new Map<string, PlacedRoom[]>();
    for (const r of [...this.rooms].sort((a, b) => Number(!!a.room.partOf) - Number(!!b.room.partOf))) {
      const key = r.room.partOf ?? r.key;
      whole.set(key, (r.parts = whole.get(key) ?? []));
      r.parts.push(r);
      r.named = r;
    }
    for (const parts of whole.values())
      for (const level of new Set(parts.map((r) => r.levelIndex))) {
        const here = parts.filter((r) => r.levelIndex === level);
        piecesOf(here.map((r) => r.room.polygon)).forEach((first, i) => (here[i].named = here[first]));
      }
    this.openings = [...walls.entries()].flatMap(([levelId, ws]) =>
      ws.flatMap((w) =>
        w.openings
          .filter((o) => o.cover || o.contact || o.tilt || o.lock || o.blind)
          .map((o) => {
            const len = Math.hypot(w.line[1][0] - w.line[0][0], w.line[1][1] - w.line[0][1]) || 1;
            const t = (o.start + o.end) / 2 / len;
            const at: Vec2 = [w.line[0][0] + (w.line[1][0] - w.line[0][0]) * t, w.line[0][1] + (w.line[1][1] - w.line[0][1]) * t];
            return { levelId, id: o.id, room: o.room, cover: o.cover, ...(o.coverStyle ? { coverStyle: o.coverStyle } : {}), contact: o.contact, ...(o.tilt ? { tilt: o.tilt } : {}), lock: o.lock, blind: o.blind, at, top: o.sill + o.height };
          }),
      ),
    );
    const left = this.renderer.cameraLeft;
    const only = this._only && this.rooms.find((r) => r.key === this._only);
    this._only = only ? only.key : null;
    // (its walls towards the viewer are low from the steep view of a floor, too: to look in is what it is for)
    const drawn = only ? onlyRooms(house, walls, [only.key]) : { house, walls };
    this.renderer.setModel(drawn.house, drawn.walls, only ? { ...this.view, roof: false, only: true, cutBelow: this.config.view?.cut_below ?? 90 } : this.view);
    this.sunPathKey = "";
    if (this.config.energy) {
      this.renderer.setEnergy(house.energy.map((e) => ({ key: `energy-${e.index}`, to: e.to === null ? null : `energy-${e.to}`, kind: e.kind, levelIndex: e.levelIndex, at: e.at, roof: e.roof })));
      if (!this.energyPrefs) void this.loadEnergyPrefs();
    }
    this.renderer.setRobots(house.robots.map((r) => ({ key: `robot-${r.index}`, kind: r.kind, levelIndex: r.levelIndex, dock: r.dock })));
    // pieces linked to something other than a light (lights glow with the lamps)
    this.devices = [...new Set(house.levels.flatMap((l) => l.rooms.flatMap((r) => r.furniture.map((f) => f.entity ?? "")))).values()].filter((e) => e && !e.startsWith("light."));
    // keep the focused floor across model updates, if it still exists; a plan always shows one
    if (!this._level && !this._section && (this.plan || (this.config.level && !this.wholeHouse))) {
      this._level = (only && only.levelId) || this.startLevel(house);
      if (this.plan && !this.config.level) this.startedOn = this._level;
    }
    const focused = this._level ? house.levels.find((l) => l.id === this._level) : undefined;
    this._level = focused?.id ?? null;
    this._hover = null;
    if (!focused) this.closeTo = null;
    if (focused) await this.renderer.setFocus(focused.index, false, this.closeTo);
    // the same house built again (a layer, the roof, an edit): seen from where the viewer turned it
    this.renderer.restoreCamera(left);
    this.stateSignature = "";
    this.syncStates();
    this.scheduleDraw();
  }

  // ----- energy overlay -----

  private onVisibility = () => this.animateFlows();

  private async loadEnergyPrefs() {
    try {
      this.energyPrefs = await this.hass!.callWS<EnergyPrefs>({ type: "energy/get_prefs" });
    } catch {
      this.energyPrefs = { energy_sources: [], device_consumption: [] };
    }
    this.stateSignature = "";
    this.syncStates();
  }

  /** Whether something moves: energy flowing, a linked fan or drum turning, a door opening, a light's effect. */
  private get moving() {
    return !!this.renderer && ((!!this.config.energy && this.renderer.flowing) || this.renderer.spinning || this.renderer.leavesMoving || this.renderer.weatherFalling || this.renderer.gliding || this.renderer.lightEffects);
  }

  /**
   * Runs the animation while something moves and the card is seen: about 30 frames a
   * second for flows, 15 when only fans turn (a wall tablet runs all day).
   */
  private animateFlows() {
    cancelAnimationFrame(this.flowFrame);
    if (!this.moving || !this.visible || document.visibilityState === "hidden") return;
    const step = (now: number) => {
      if (!this.renderer || !this.moving || !this.visible || document.visibilityState === "hidden") return;
      const frame = this.quality === "low" ? 66 : (this.config.energy && this.renderer.flowing) || this.renderer.leavesMoving ? 33 : 66;
      if (now - this.lastFlowFrame >= frame && !this.transitioning) {
        this.lastFlowFrame = now;
        const gliding = this.renderer.gliding;
        this.renderer.draw(now);
        // a robot's label goes with it (the rest of the labels stay where they are)
        if (gliding) this.placeRobotLabels();
      }
      this.flowFrame = requestAnimationFrame(step);
    };
    this.flowFrame = requestAnimationFrame(step);
  }

  /** What a tap on a linked piece does: toggle what can be toggled, else HA's details. */
  private useEntity(entity: string) {
    if (this.ownAction(entity, "tap")) return;
    const domain = entity.split(".")[0];
    // (a blind or an awning opens or closes)
    if (domain === "media_player") this._popup = { key: entity, name: this.entityName(entity), media: entity, sections: [] };
    // a smart lock on its own (a piece linked to it) locks and unlocks like the one on a door
    else if (domain === "lock") this.useLock(entity);
    else if (["light", "switch", "fan", "input_boolean", "cover"].includes(domain)) {
      this.noteToggle(entity);
      void this.hass?.callService("homeassistant", "toggle", {}, { entity_id: entity });
    } else this.moreInfo(entity);
  }

  // ----- feedback: a short note of what a tap or a drag did -----

  /** Shows a note for two seconds, unless the card opts out with `feedback: false`. */
  private note(text: string) {
    if (this.config.feedback === false) return;
    this._note = text;
    clearTimeout(this.noteTimer);
    this.noteTimer = window.setTimeout(() => (this._note = null), 2200);
  }

  /**
   * Everything off: the lights, fans and media on the floor shown (all floors in the overview)
   * that are on go off, and for ten seconds an undo brings each back as it was.
   */
  private allOffNow() {
    const hass = this.hass;
    if (!hass || !this.house) return;
    const shown = (levelId: string) => !this._level || levelId === this._level;
    const lamps = this.lamps.filter((l) => shown(l.levelId)).map((l) => l.entity);
    const devices = this.house.levels
      .filter((l) => shown(l.id))
      .flatMap((l) => l.rooms.flatMap((r) => r.furniture.map((f) => f.entity ?? "")))
      .filter((e) => e.startsWith("fan.") || e.startsWith("media_player."));
    this.runAll(allOff(hass, [...lamps, ...devices]), "card.all_off_note", "card.all_off_none");
  }

  /** Runs a switch-everything plan and offers its undo for ten seconds; a note when there is nothing to do. */
  private runAll(plan: AllOff, done: StringKey, none: StringKey) {
    const hass = this.hass;
    if (!hass) return;
    if (!plan.entities.length) return this.note(this.t(none));
    for (const c of plan.off) void hass.callService(c.domain, c.service, c.data, { entity_id: c.entity_id });
    clearTimeout(this.undoTimer);
    this._note = null;
    this._undo = {
      text: this.t(done, { count: plan.entities.length }),
      // one after another: a TV is on before it plays again
      run: async () => {
        for (const c of plan.undo) await this.hass?.callService(c.domain, c.service, c.data, { entity_id: c.entity_id });
      },
    };
    this.undoTimer = window.setTimeout(() => (this._undo = null), 10000);
  }

  private undoNow() {
    const undo = this._undo;
    clearTimeout(this.undoTimer);
    this._undo = null;
    if (undo) void undo.run();
  }

  private entityName(entity: string) {
    return entityName(this.hass, this.hass?.states[entity]) ?? entity;
  }

  /** The note for toggling an entity, from the state it is in now. */
  private noteToggle(entity: string) {
    const state = this.hass?.states[entity]?.state;
    if (!state) return;
    const name = this.entityName(entity);
    if (entity.startsWith("cover.")) this.note(this.t(state === "closed" || state === "closing" ? "card.note_opening" : "card.note_closing", { name }));
    else if (entity.startsWith("lock.")) this.note(this.t(state === "locked" ? "card.note_unlocked" : "card.note_locked", { name }));
    else if (entity.startsWith("media_player.")) this.note(this.t(state === "off" ? "card.note_on" : "card.note_off", { name }));
    else this.note(this.t(state === "on" ? "card.note_off" : "card.note_on", { name }));
  }

  /** Runs the card's own action for an entity through HA's action handler; false if it has none. */
  private ownAction(entity: string, kind: "tap" | "hold"): boolean {
    const own = this.config.actions?.[entity];
    if (!own?.[`${kind}_action`]) return false;
    this.act({ entity, ...own }, kind);
    return true;
  }

  /** Has HA do an action; one for this card (`fire-dom-event` with `homeslice:`) starts here, as HA sends it from the top of the page. */
  private act(config: object, kind: "tap" | "hold") {
    const own = (config as Record<string, { action?: string; homeslice?: unknown } | undefined>)[`${kind}_action`];
    const here = own?.action === "fire-dom-event" && own.homeslice;
    this.dispatchEvent(new CustomEvent(here ? "ll-custom" : "hass-action", { detail: here ? own : { config, action: kind }, bubbles: true, composed: true }));
  }

  /** A long press: the card's own hold action, else the window's controls (see openingPopup), else HA's details. */
  private hold(entity: string) {
    if (this.ownAction(entity, "hold")) return;
    if (!this.openingPopup(entity) && !this.lockPopup(entity)) this.moreInfo(entity);
  }

  /** A lock that can open the door: its own popup (lock, unlock, open the door). False for anything else: HA's details do. */
  private lockPopup(entity: string): boolean {
    if (!this.hass?.states[entity] || !lockOpens(this.hass, entity)) return false;
    this._popup = { key: `lock:${entity}`, name: this.entityName(entity), sections: [{ title: "", cards: [{ type: "tile", entity, features: lockFeatures(this.hass, entity) }] }] };
    return true;
  }

  /**
   * A window's own popup, for one with more to control than a tap does: a shutter that tilts,
   * a motorised window (opened, closed and tilted), a lock that opens the door, or several things linked to it. Each gets
   * Home Assistant's tile with the controls it supports. False if the window has none of that.
   */
  private openingPopup(entity: string): boolean {
    const hass = this.hass;
    const o = this.openings.find((x) => [x.cover, x.contact, x.tilt, x.lock, x.blind].includes(entity));
    if (!hass || !o) return false;
    const motor = o.contact?.startsWith("cover.") ? o.contact : undefined;
    const tilts = (e?: string) => !!e && coverFeatures(hass, e).length > 1;
    const linked = [o.cover, motor ?? o.contact, o.tilt, o.blind, o.lock].filter((e): e is string => !!e && !!hass.states[e]);
    if (!motor && !tilts(o.cover) && !tilts(o.blind) && !(o.lock && lockOpens(hass, o.lock)) && linked.length < 2) return false;
    const cards = linked.map((e) => ({ type: "tile", entity: e, ...(e.startsWith("cover.") ? { features: coverFeatures(hass, e) } : e.startsWith("lock.") ? { features: lockFeatures(hass, e) } : {}) }));
    const room = this.rooms.find((r) => r.key === `${o.levelId}/${o.room}`);
    this._popup = { key: `opening:${o.levelId}:${o.id}`, name: room ? this.roomName(room) : this.entityName(entity), sections: [{ title: "", cards }] };
    return true;
  }

  // ----- other cards on the card -----

  /** Card elements by their place in `overlays` (made once, kept while the config is). */
  private overlayCards = new Map<string, HTMLElement & { hass?: Hass }>();

  private renderOverlays(layer: "front" | "behind") {
    const list = (this.config.overlays ?? []).map((o, i) => ({ o, i })).filter(({ o }) => (o.layer ?? "front") === layer && o.card && placedOver(o));
    if (!list.length) return nothing;
    const shown = (o: CardOverlay) => !o.levels?.length || o.levels.includes(this._level ?? "overview");
    return list.map(({ o, i }) => {
      const style = [o.top !== undefined ? `top:${o.top}` : "", o.left !== undefined ? `left:${o.left}` : "", o.right !== undefined ? `right:${o.right}` : "", o.bottom !== undefined ? `bottom:${o.bottom}` : "", `width:${o.width ?? "260px"}`].filter(Boolean).join(";");
      return html`<div class="card-overlay ${layer} ${shown(o) ? "" : "hidden"}" data-overlay=${i} style=${style}></div>`;
    });
  }

  /** Puts HA's cards into their places (after a render; made once per config). */
  private async fillOverlays() {
    const overlays = this.config.overlays ?? [];
    if (!overlays.length || !this.hass) return;
    const helpers = await window.loadCardHelpers?.();
    if (!helpers) return;
    for (const [i, o] of overlays.entries()) {
      const box = this.renderRoot.querySelector<HTMLElement>(`.card-overlay[data-overlay="${i}"]`);
      if (!box) continue;
      const key = `${i}:${JSON.stringify(o.card)}`;
      let el = this.overlayCards.get(key);
      if (!el) {
        await preloadCard(helpers, String(o.card.type));
        el = helpers.createCardElement(o.card);
        this.overlayCards.set(key, el);
      }
      el.hass = this.hass;
      if (el.parentElement !== box) box.replaceChildren(el);
    }
  }

  // ----- people -----

  /** Where each person is: their room sensor's area, a spot of their own in it. */
  private placedPeople(hass: Hass) {
    const out: { key: string; levelId: string; at: Vec2; color: string; name: string; picture?: string; pet?: boolean }[] = [];
    const perRoom = new Map<string, number>();
    (this.config.people ?? []).forEach((p, i) => {
      const person = hass.states[p.person];
      if (!person || !(person.state === "home" || (p.pet && person.state === "on"))) return;
      const value = hass.states[p.room]?.state ?? "";
      const areaId = hass.areas?.[value] ? value : Object.values(hass.areas ?? {}).find((a) => a.name.toLowerCase() === value.toLowerCase())?.area_id;
      const r = areaId ? this.roomOf(areaId) : undefined;
      if (!r) return;
      // side by side when several are in one room, a little off its label
      const n = perRoom.get(r.key) ?? 0;
      perRoom.set(r.key, n + 1);
      const at: Vec2 = [r.point[0] + 0.7 + n * 0.5, r.point[1] + 0.4];
      out.push({ key: p.person, levelId: r.levelId, at, color: p.color ?? PERSON_COLORS[i % PERSON_COLORS.length], name: entityName(this.hass, person) ?? p.person, picture: person.attributes.entity_picture as string | undefined, ...(p.pet ? { pet: true } : {}) });
    });
    return out;
  }

  private personLabels() {
    if (!this.renderer || !this.hass) return [];
    return this.placedPeople(this.hass).flatMap((p) => {
      if ((this._level && p.levelId !== this._level) || !this.renderer!.isLevelVisible(p.levelId)) return [];
      const xy = this.overFloor(p.levelId, p.at, p.pet ? 0.75 : 1.75);
      return xy ? [{ ...p, ...xy }] : [];
    });
  }

  // ----- walking through the house -----

  private _walking = false;
  private lookFrom: { x: number; y: number } | null = null;
  private walkKeys = new Set<string>();
  private walkFrame = 0;
  /** The touch stick: -1…1 forward and sideways (turning). */
  private stick: { forward: number; turn: number } | null = null;

  private async startWalk() {
    if (!this.house || !this.renderer) return;
    const levelId = this._level ?? this.startLevel(this.house) ?? this.house.levels[0]?.id;
    const level = this.house.levels.find((l) => l.id === levelId);
    const room = level?.rooms.find((r) => r.kind === "room") ?? level?.rooms[0];
    if (!level || !room) return;
    this.closePopup();
    this.walkReturn = this._level;
    if (this._only) await this.draw(null);
    if (this._level !== level.id) await this.selectLevel(level.id);
    this._walking = true;
    this._labels = [];
    this._lampButtons = [];
    this.renderer.setWalk({ levelId: level.id, at: labelPoint(room.polygon), yaw: 180, pitch: -5 });
    window.addEventListener("keydown", this.walkKeyDown);
    window.addEventListener("keyup", this.walkKeyUp);
  }

  private async stopWalk() {
    this._walking = false;
    this.walkKeys.clear();
    this.stick = null;
    cancelAnimationFrame(this.walkFrame);
    this.walkFrame = 0;
    window.removeEventListener("keydown", this.walkKeyDown);
    window.removeEventListener("keyup", this.walkKeyUp);
    this.renderer?.setWalk(null);
    // back to what was shown before
    const back = this.walkReturn;
    if (back !== this._level) await this.selectLevel(back ?? this._level);
    else await this.resetView();
    this.placeLabels();
  }

  private walkReturn: string | null = null;

  private walkKeyDown = (e: KeyboardEvent) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d", "W", "A", "S", "D"].includes(e.key)) return;
    e.preventDefault();
    this.walkKeys.add(e.key.toLowerCase());
    this.walkLoop();
  };

  private walkKeyUp = (e: KeyboardEvent) => {
    this.walkKeys.delete(e.key.toLowerCase());
  };

  /** Moves while keys are held or the stick is pushed: about 1.4 m and 90° a second. */
  private walkLoop() {
    if (this.walkFrame) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const k = this.walkKeys;
      const forward = (k.has("arrowup") || k.has("w") ? 1 : 0) - (k.has("arrowdown") || k.has("s") ? 1 : 0) + (this.stick?.forward ?? 0);
      const turn = (k.has("arrowright") || k.has("d") ? 1 : 0) - (k.has("arrowleft") || k.has("a") ? 1 : 0) + (this.stick?.turn ?? 0);
      if (!this._walking || (!forward && !turn) || !this.renderer?.walking || !this.house) {
        this.walkFrame = 0;
        return;
      }
      this.walkStep(forward * 1.4 * dt, turn * 90 * dt);
      this.walkFrame = requestAnimationFrame(step);
    };
    this.walkFrame = requestAnimationFrame(step);
  }

  /** One step: turn, then move forward as far as walls allow. */
  walkStep(metres: number, degrees: number) {
    const v = this.renderer?.walking;
    const level = this.house?.levels.find((l) => l.id === v?.levelId);
    if (!v || !level) return;
    const yaw = v.yaw + degrees;
    const a = (yaw * Math.PI) / 180;
    const to: Vec2 = [v.at[0] + Math.sin(a) * metres, v.at[1] - Math.cos(a) * metres];
    const at = walkStep(level, this.walls.get(level.id) ?? [], v.at, to);
    this.renderer!.setWalk({ ...v, yaw, at });
  }

  private onStick = (e: PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    if (e.type === "pointerdown") el.setPointerCapture(e.pointerId);
    if (e.type === "pointerup" || e.type === "pointercancel") {
      this.stick = null;
      el.style.setProperty("--sx", "0px");
      el.style.setProperty("--sy", "0px");
      return;
    }
    if (e.type === "pointermove" && !el.hasPointerCapture(e.pointerId)) return;
    const r = el.getBoundingClientRect();
    const half = r.width / 2;
    const dx = Math.max(-1, Math.min(1, (e.clientX - r.left - half) / half));
    const dy = Math.max(-1, Math.min(1, (e.clientY - r.top - half) / half));
    el.style.setProperty("--sx", `${dx * half * 0.6}px`);
    el.style.setProperty("--sy", `${dy * half * 0.6}px`);
    this.stick = { forward: -dy, turn: dx };
    this.walkLoop();
  };

  private renderWalk() {
    if (!this.config.walk || !this.house) return nothing;
    // (its button is with the controls)
    if (!this._walking) return nothing;
    return html`<div class="stick" @pointerdown=${this.onStick} @pointermove=${this.onStick} @pointerup=${this.onStick} @pointercancel=${this.onStick} aria-hidden="true"><i></i></div>
      <button class="walk-close" title=${this.t("card.walk_stop")} @click=${() => this.stopWalk()}><ha-icon icon="mdi:close"></ha-icon></button>
      <div class="walk-hint">${this.t("card.walk_hint")}</div>`;
  }

  // ----- time travel -----

  private _replay: { history: History; t: number; playing: boolean; loading?: boolean } | null = null;
  private replayTimer = 0;

  private async openTimeTravel() {
    if (!this.hass) return;
    const ids = Object.keys(this.hass.states).filter((id) => HISTORY_DOMAINS.includes(id.split(".")[0]));
    const now = Date.now();
    this._replay = { history: { start: now - 864e5, end: now, series: new Map(), events: [] }, t: now - 864e5, playing: false, loading: true };
    try {
      const history = await loadHistory(this.hass, ids, 24, now);
      if (!this._replay) return;
      this._replay = { history, t: history.start, playing: true };
      this.playReplay();
    } catch {
      this.closeTimeTravel();
    }
  }

  private playReplay() {
    clearInterval(this.replayTimer);
    if (!this._replay?.playing) return;
    // a day in about fifty seconds
    this.replayTimer = window.setInterval(() => {
      const r = this._replay;
      if (!r) return clearInterval(this.replayTimer);
      const t = Math.min(r.history.end, r.t + 3 * 60000);
      this._replay = { ...r, t, playing: t < r.history.end };
      this.stateSignature = "";
      this.syncStates();
      if (t >= r.history.end) clearInterval(this.replayTimer);
    }, 100);
  }

  private seekReplay(t: number) {
    if (!this._replay) return;
    this._replay = { ...this._replay, t, playing: false };
    clearInterval(this.replayTimer);
    this.stateSignature = "";
    this.syncStates();
  }

  private closeTimeTravel() {
    clearInterval(this.replayTimer);
    this._replay = null;
    this.stateSignature = "";
    this.syncStates();
  }

  private renderTimeTravel() {
    if (!this.config.time_travel) return nothing;
    const r = this._replay;
    // (its button is with the controls)
    if (!r) return nothing;
    const span = r.history.end - r.history.start || 1;
    const when = new Date(r.t);
    return html`<div class="time-travel" role="group" aria-label=${this.t("card.time_travel")}>
      <button title=${r.playing ? this.t("card.pause") : this.t("card.play")} ?disabled=${!!r.loading} @click=${() => {
        if (!this._replay) return;
        const restart = this._replay.t >= this._replay.history.end;
        this._replay = { ...this._replay, playing: !this._replay.playing, t: restart ? this._replay.history.start : this._replay.t };
        this.playReplay();
      }}><ha-icon icon=${r.playing ? "mdi:pause" : "mdi:play"}></ha-icon></button>
      <div class="track">
        ${r.history.events.map((e) => html`<i class="tick" style="left:${((e.t - r.history.start) / span) * 100}%"></i>`)}
        <input type="range" min=${r.history.start} max=${r.history.end} step="60000" .value=${String(r.t)} @input=${(e: Event) => this.seekReplay(Number((e.target as HTMLInputElement).value))} />
      </div>
      <span class="when">${r.loading ? "…" : `${when.toDateString() === new Date().toDateString() ? "" : `${this.t("card.yesterday")} `}${clockText(this.hass, when)}`}</span>
      <button title=${this.t("card.back_to_now")} @click=${() => this.closeTimeTravel()}><ha-icon icon="mdi:close"></ha-icon></button>
    </div>`;
  }

  // ----- the sun's path -----

  private sunPathKey = "";
  private _sunTimes: { x: number; y: number; text: string }[] = [];
  private sunTimes: Date[] = [];

  /** Draws today's sun path (again when the day or the sun's place on it changes). */
  private updateSunPath(hass: Hass) {
    const lat = hass.config?.latitude;
    const lon = hass.config?.longitude;
    if (!this.config.sun_path || lat === undefined || lon === undefined || !this.house || !this.renderer) {
      if (this.renderer?.sunPathShown) {
        this.renderer.setSunPath(null, null);
        this.sunTimes = [];
        this.scheduleDraw();
      }
      this.sunPathKey = "";
      return;
    }
    const now = new Date();
    // redraw every ten minutes: the sun moves along
    const key = `${now.toDateString()}/${Math.floor((now.getHours() * 60 + now.getMinutes()) / 10)}/${this.house.north}`;
    if (key === this.sunPathKey) return;
    this.sunPathKey = key;
    const path = sunPath(now, lat, lon);
    const turn = (p: { azimuth: number; elevation: number }) => ({ azimuth: p.azimuth - this.house!.north, elevation: p.elevation });
    const here = sunPosition(now, lat, lon);
    this.renderer.setSunPath(path.map(turn), turn(here));
    const up = path.filter((p) => p.elevation > 0);
    this.sunTimes = up.length ? [up[0].time, up.at(-1)!.time] : [];
    this.scheduleDraw();
  }

  private sunTimeLabels() {
    if (!this.renderer || !this.sunTimes.length || this._level) return [];
    const fmt = (d: Date) => clockText(this.hass, d);
    return this.renderer.projectSunPath().map((p, i) => ({ ...p, text: `${i ? "☾ " : "☀ "}${fmt(this.sunTimes[i])}` }));
  }

  // ----- weather -----

  /** The card's weather and snow sensor: its own, or the house's (`true`). */
  private get weather() {
    return this.config.weather === true ? this.house?.weather : this.config.weather || undefined;
  }
  private get snowDepth() {
    return this.config.snow_depth === true ? this.house?.snowDepth : this.config.snow_depth || undefined;
  }

  private renderWeather() {
    const id = this.weather;
    const st = id ? this.hass?.states[id] : undefined;
    if (!id || !st) return nothing;
    const t = Number(st.attributes.temperature);
    const unit = (st.attributes.temperature_unit as string | undefined) ?? "°";
    const text = Number.isFinite(t) ? `${formatNumber(this.hass?.locale, t, Math.abs(t) < 10 && !Number.isInteger(t) ? 1 : 0)} ${unit}` : "";
    return html`<button class="weather ${this.config.clock ? "below-clock" : ""}" title=${st.state} @click=${() => this.moreInfo(id)}>
      <ha-icon icon=${WEATHER_ICONS[st.state] ?? "mdi:weather-partly-cloudy"}></ha-icon><span>${text}</span>
    </button>`;
  }

  // ----- shortcut buttons -----

  private shortcutHold = 0;
  private shortcutHeld = false;

  // ----- summaries: entities as badges in Home Assistant's style -----

  private updateSummaries() {
    const list = this.config?.summaries;
    if (!list?.length || !this.hass || !this.house) {
      if (this._summaries.length) this._summaries = [];
      this.summarySignature = "";
      return;
    }
    // the rooms on show: the focused floor's, or the whole house's
    // (a summary with `scope: house` takes the whole house's, so its badges don't change with the floor)
    const roomsOf = (levelId: string | null) => this.wholeRooms(levelId).map((parts) => ({ key: parts[0].key, name: this.roomName(parts[0]), areaId: this.areasOf(parts), lights: this.partLights(...parts) }));
    const floorRooms = roomsOf(this._level);
    const houseRooms = this._level ? roomsOf(null) : floorRooms;
    const texts = this.summaryTexts();
    const next = list.map((cfg, index) => ({ index, cfg, badges: summaryShown(cfg, this._level) ? summaryBadges(this.hass!, cfg, cfg.scope === "house" ? houseRooms : floorRooms, texts) : [] })).filter((x) => x.badges.length);
    const signature = JSON.stringify(next.map((x) => [x.index, x.badges]));
    if (signature === this.summarySignature) return;
    this.summarySignature = signature;
    this._summaries = next;
  }

  private summaryTexts(): SummaryTexts {
    const format = (this.hass as unknown as { formatEntityState?: (s: unknown) => string }).formatEntityState;
    return {
      on: this.t("card.summary_on"),
      off: this.t("card.summary_off"),
      count: (word, count) => this.t(`card.summary_count_${word}`, { count }),
      none: (word) => this.t(`card.summary_none_${word}`),
      typeName: (domain) => (SUMMARY_TYPES.includes(domain) ? this.t(`card.summary_type_${domain}` as StringKey) : undefined),
      formatState: (s) => format?.(s) ?? `${s.state}${s.attributes.unit_of_measurement ? ` ${s.attributes.unit_of_measurement}` : ""}`,
    };
  }

  /** Over the house (`over`), or the strip below it with the cards that have no place either. */
  private renderSummaries(over: boolean) {
    const groups = this._summaries.filter((x) => summaryOver(x.cfg) === over);
    const cards = over ? [] : (this.config.overlays ?? []).map((o, i) => ({ o, i })).filter(({ o }) => o.card && !placedOver(o));
    const signal = over ? nothing : this.renderSignalChip();
    const controls = over ? [] : this.groupsAt("below");
    if (!groups.length && !cards.length && !controls.length && signal === nothing) return nothing;
    const list = groups.map(({ index, cfg, badges }) => {
      const style = over ? (["top", "left", "right", "bottom"] as const).filter((k) => cfg[k] !== undefined).map((k) => `${k}:${cfg[k]}`).join(";") : "";
      return html`<div class="summary ${cfg.style === "icons" ? "icons" : ""} ${cfg.direction === "column" ? "column" : ""}" data-summary=${index} style=${style}>
        ${badges.map((b) => this.renderBadge(b, cfg))}
      </div>`;
    });
    if (over) return list;
    const shown = (o: CardOverlay) => !o.levels?.length || o.levels.includes(this._level ?? "overview");
    return html`<div class="summaries-below">
      ${signal}${controls.length ? html`<div class="groups below">${controls.map((x) => this.renderGroup(x.group, x.index, x.choices, "below"))}</div>` : nothing}${list}
      ${cards.length
        ? html`<div class="below-cards">
            ${cards.map(({ o, i }) => html`<div class="card-overlay below ${shown(o) ? "" : "hidden"}" data-overlay=${i} style="width:${o.width ?? "260px"}"></div>`)}
          </div>`
        : nothing}
    </div>`;
  }

  private renderBadge(b: SummaryBadge, cfg: SummaryConfig) {
    const lights = b.entities.every((e) => e.startsWith("light."));
    const label = `${b.name}: ${b.state}`;
    // the name small above the state, as Home Assistant's badges have it; alone, the name in the state's place
    const content = html`<ha-icon icon=${b.icon}></ha-icon>${cfg.style === "icons"
      ? nothing
      : b.showState
        ? html`<span class="info"><span class="badge-name">${b.name}</span><span class="badge-state">${b.state}</span></span>`
        : html`<span class="info"><span class="badge-state badge-only">${b.name}</span></span>`}`;
    // (a count of lights or covers: the list of them)
    const kind = cfg.type === "light" || cfg.type === "cover" ? cfg.type : null;
    const details = () => (b.room ? this.openPopup(b.room) : b.entities.length === 1 ? this.hold(b.entities[0]) : kind ? this.openMenu(kind) : undefined);
    if (lights) {
      // like a lamp button: a tap switches, a drag up or down dims, a long press shows the room or the light
      return html`<button
        class="badge lights ${b.active ? "active" : ""}"
        style="--badge-color:${b.color}"
        title=${label}
        aria-label=${label}
        data-badge=${b.key}
        @pointerdown=${(e: PointerEvent) => this.lampDown(e, b.entities, details)}
        @pointermove=${this.lampMove}
        @pointerup=${this.lampUp}
        @pointercancel=${this.lampUp}
        @contextmenu=${(e: Event) => {
          e.preventDefault();
          details();
        }}
        @click=${() => this.lampClick(() => this.switchBadge(b))}
      >
        ${content}
      </button>`;
    }
    const toggles = b.entities.length === 1 && ["switch", "fan", "input_boolean"].includes(b.entities[0].slice(0, b.entities[0].indexOf(".")));
    return html`<button
      class="badge ${b.active ? "active" : ""}"
      style="--badge-color:${b.color}"
      title=${label}
      aria-label=${label}
      data-badge=${b.key}
      @contextmenu=${(e: Event) => {
        e.preventDefault();
        details();
      }}
      @click=${() => {
        // switches switch; locks, covers and sensors show their details (no unlocking by a stray tap)
        if (toggles) {
          this.note(this.t(b.active ? "card.note_off" : "card.note_on", { name: b.name }));
          void this.hass?.callService("homeassistant", "toggle", {}, { entity_id: b.entities });
        } else details();
      }}
    >
      ${content}
    </button>`;
  }

  /** A tap on a light badge: a room or a light switches; a count only switches off (never every light on). */
  private switchBadge(b: Pick<SummaryBadge, "entities" | "active" | "room" | "name">) {
    if (!this.hass) return;
    if (!b.room && b.entities.length > 1 && !b.active) return;
    const entity_id = b.active ? b.entities.filter((e) => this.hass!.states[e]?.state === "on") : b.entities;
    const name = b.room ? b.name : b.entities.length === 1 ? b.name : this.t("card.note_lights");
    this.note(this.t(b.active ? (b.room ? "card.note_lights_off" : "card.note_off") : b.room ? "card.note_lights_on" : "card.note_on", { name }));
    void this.hass.callService("light", b.active ? "turn_off" : "turn_on", {}, { entity_id });
  }

  /** A state as Home Assistant writes it. */
  private stateText(s: Hass["states"][string]) {
    const format = (this.hass as unknown as { formatEntityState?: (s: unknown) => string }).formatEntityState;
    return format?.(s) ?? `${s.state}${s.attributes.unit_of_measurement ? ` ${s.attributes.unit_of_measurement}` : ""}`;
  }

  private shortcuts(buttons: ShortcutButton[]): Choice[] {
    return buttons
      .filter((b) => this.hass && b.entity && (!b.level || b.level === this._level))
      .map((b) => {
        const state = this.hass!.states[b.entity];
        const name = b.name ?? entityName(this.hass, state) ?? b.entity;
        return {
          id: b.entity,
          name,
          text: name,
          icon: b.icon ?? (state?.attributes.icon as string | undefined) ?? shortcutIcon(b.entity),
          active: state?.state === "on",
          toggle: true,
          ...(state && !/^(scene|script|button|input_button)\./.test(b.entity) ? { says: this.stateText(state) } : {}),
          ...(state && b.entity.startsWith("light.") ? { lights: { entities: [b.entity] } } : {}),
          pick: () => this.useShortcut(b),
          hold: () => {
            if (b.hold_action) this.act(b, "hold");
            else this.moreInfo(b.entity);
          },
        };
      });
  }

  /** A long press does something else than a tap (where there is something). */
  private pressDown(hold?: () => void) {
    this.shortcutHeld = false;
    clearTimeout(this.shortcutHold);
    if (!hold) return;
    this.shortcutHold = window.setTimeout(() => {
      this.shortcutHeld = true;
      hold();
    }, 550);
  }

  /** A right click is a long press. */
  private rightClick(hold: (() => void) | undefined) {
    return (
      hold &&
      ((e: Event) => {
        e.preventDefault();
        clearTimeout(this.shortcutHold);
        // (a phone sends one for the long press itself)
        if (this.shortcutHeld) return;
        this.shortcutHeld = true;
        window.setTimeout(() => (this.shortcutHeld = false), 800);
        hold();
      })
    );
  }

  private renderShortcuts() {
    const buttons = this.shortcuts(this.config.buttons ?? []);
    if (!buttons.length) return nothing;
    return html`<div class="shortcuts">
      ${buttons.map(
        (b) => html`<button
          class=${b.active ? "on" : ""}
          title=${b.name}
          @pointerdown=${() => this.pressDown(b.hold)}
          @pointerup=${() => clearTimeout(this.shortcutHold)}
          @pointerleave=${() => clearTimeout(this.shortcutHold)}
          @click=${() => !this.shortcutHeld && b.pick()}
        >
          <ha-icon icon=${b.icon!}></ha-icon><span>${b.name}</span>
        </button>`,
      )}
    </div>`;
  }

  private useShortcut(b: ShortcutButton) {
    if (b.tap_action) {
      this.act(b, "tap");
      return;
    }
    const domain = b.entity.split(".")[0];
    const name = b.name ?? this.entityName(b.entity);
    if (domain === "scene" || domain === "script") {
      this.note(this.t("card.note_ran", { name }));
      void this.hass?.callService(domain, "turn_on", {}, { entity_id: b.entity });
    } else if (["light", "switch", "fan", "input_boolean", "cover", "lock", "media_player"].includes(domain)) {
      this.noteToggle(b.entity);
      void this.hass?.callService("homeassistant", "toggle", {}, { entity_id: b.entity });
    } else if (domain === "button" || domain === "input_button") {
      this.note(this.t("card.note_pressed", { name }));
      void this.hass?.callService(domain, "press", {}, { entity_id: b.entity });
    } else this.moreInfo(b.entity);
  }

  /** HA's own details dialog for an entity. */
  private moreInfo(entityId: string) {
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  private _people: { key: string; x: number; y: number; color: string; name: string; picture?: string; pet?: boolean }[] = [];
  /** `open`: what a tap does instead of HA's details (what needs doing there). */
  private _badges: { entity: string; x: number; y: number; icon: string; text: string; title?: string; signal?: boolean; urgent: boolean; open?: () => void }[] = [];
  private _openingBadges: { key: string; entity: string; x: number; y: number; icon: string; text: string; urgent: boolean; lock?: boolean }[] = [];

  /** A placed piece's tags, from its built-in model (or the type's default piece). */
  private pieceTags(f: { type: FurnitureType; model?: string; mount: FurnitureMount }): Tag[] {
    const kind = f.model?.startsWith("modern:") ? f.model.slice(7) : f.model ? undefined : defaultKind(f.type, f.mount);
    return kindTags(kind, f.type);
  }

  /**
   * Power and energy readings above pieces go with the energy overlay on a card that lets one switch
   * it (a layer, a button of one's own, or on by itself and switched off); else they always show.
   */
  private get powerHidden(): boolean {
    const c = this.config;
    const switched = !!this.baseConfig.energy || !!c.layers?.includes("energy") || !!c.controls?.some((g) => (g?.items ?? []).some((x) => isPreset(x) && x.energy !== undefined));
    return switched && !c.energy;
  }

  /** Notes above the linked pieces that need attention, on the floors shown. */
  private pieceBadges() {
    if (!this.house || !this.renderer || !this.hass || this.config.badges === false) return [];
    const powerHidden = this.powerHidden;
    return this.house.levels.flatMap((level) => {
      if ((this._level && level.id !== this._level) || !this.renderer!.isLevelVisible(level.id)) return [];
      return level.rooms.flatMap((room) =>
        room.furniture.flatMap((f) => {
          const tags = this.pieceTags(f);
          // a car that is away: no piece, no note
          if (f.entity && deviceLook(this.hass!, f.entity)?.present === false) return [];
          const badge = f.entity ? pieceBadge(this.hass!, f.entity, tags) : null;
          // else its readings (a car's charge and range; a washer's time left, counted down)
          const shown = (f.readings ?? []).filter((r) => !powerHidden || !readsPower(this.hass!, r));
          const readings = shown
            .map((r) => {
              const left = pieceBadge(this.hass!, r);
              return left?.key === "time_left" ? this.t("card.badge_time_left", left.vars) : this.detailText({ entity: r, name: "" }, "");
            })
            .filter(Boolean);
          if (!badge && !readings.length) return [];
          const p = this.overFloor(level.id, f.at, (f.elevation ?? 0) + f.height + 0.1);
          if (!p) return [];
          const text = [badge?.key ? this.t(`card.badge_${badge.key}`, badge.vars) : "", ...readings].filter(Boolean).join(" · ");
          return [{ entity: f.entity ?? shown[0], ...p, icon: badge?.icon ?? (tags.includes("vehicle") ? "mdi:car-info" : "mdi:information-outline"), text, urgent: !!badge?.urgent }];
        }),
      );
    });
  }

  /**
   * Notes on doors and windows: a smart lock (a tap locks or unlocks), a contact sensor that
   * stopped reporting, and, while an alarm goes off, the open ones that may have set it off.
   */
  private openingBadges() {
    if (!this.house || !this.renderer || !this.hass || this.config.badges === false) return [];
    const hass = this.hass;
    const alarm = alarmTriggered(hass);
    const stale = (this.config.sensor_timeout ?? 0) * 3600e3;
    return this.openings.flatMap((o) => {
      if ((this._level && o.levelId !== this._level) || !this.renderer!.isLevelVisible(o.levelId)) return [];
      const notes: { entity: string; icon: string; text: string; urgent: boolean; lock?: boolean }[] = [];
      const lock = o.lock ? hass.states[o.lock] : undefined;
      if (lock) {
        const s = lock.state;
        const icon = s === "locked" ? "mdi:lock" : s === "jammed" ? "mdi:lock-alert" : s === "locking" || s === "unlocking" ? "mdi:lock-clock" : s === "unavailable" ? "mdi:lock-question" : "mdi:lock-open-variant";
        notes.push({ entity: o.lock!, icon, text: this.t(`card.lock_${["locked", "jammed", "locking", "unlocking", "unavailable", "open"].includes(s) ? s : "unlocked"}` as StringKey), urgent: s === "jammed", lock: true });
      }
      const contact = o.contact ? hass.states[o.contact] : undefined;
      if (o.contact && (!contact || contact.state === "unavailable" || contact.state === "unknown" || (stale && Date.now() - Date.parse(String(contact.last_updated ?? "")) > stale))) {
        notes.push({ entity: o.contact, icon: "mdi:access-point-off", text: this.t("card.sensor_silent", { name: this.entityName(o.contact) }), urgent: false });
      } else if (alarm && (o.contact || o.tilt) && windowState(hass, o.contact, o.tilt).state !== "closed") {
        const entity = (o.contact ?? o.tilt)!;
        notes.push({ entity, icon: "mdi:alarm-light", text: this.t(windowState(hass, o.contact, o.tilt).state === "tilted" ? "card.alarm_tilted" : "card.alarm_open", { name: this.entityName(entity) }), urgent: true });
      }
      if (!notes.length) return [];
      const p = this.renderer!.project(o.levelId, o.at, o.top + 0.15);
      if (!p) return [];
      return notes.map((n, i) => ({ key: `${o.levelId}:${o.id}:${i}`, ...n, x: p.x + i * 30, y: p.y }));
    });
  }

  /** Per level: where a reading is known, from the rooms' sensors (at their middles) and placed sensor pieces. */
  private heatSamples(hass: Hass, kind: string, roomValues: (number | null)[]) {
    const out: Record<string, { at: Vec2; value: number }[]> = {};
    this.rooms.forEach((r, i) => {
      const v = roomValues[i];
      if (v !== null) (out[r.levelId] ??= []).push({ at: r.point, value: v });
    });
    for (const l of this.house!.levels)
      for (const room of l.rooms)
        for (const f of (room.sensors as Record<string, string | null> | undefined)?.[kind] === null ? [] : room.furniture) {
          const s = f.entity?.startsWith("sensor.") ? hass.states[f.entity] : undefined;
          const v = Number(s?.state);
          if (s?.attributes.device_class === kind && Number.isFinite(v)) (out[l.id] ??= []).push({ at: f.at, value: v });
        }
    return out;
  }

  // ----- the signal map: how well devices are received -----

  /** The radio the viewer picked (null: all of them); undefined: as the card says. */
  private pickedRadio: SignalKind | null | undefined;
  private get radio(): SignalKind | null {
    return this.pickedRadio === undefined ? (this.config.signal ?? null) : this.pickedRadio;
  }

  private pickRadio(kind: SignalKind | null) {
    this.pickedRadio = kind;
    this.stateSignature = "";
    this.syncStates();
    this.requestUpdate();
  }

  private radioName(kind: SignalKind) {
    return { wifi: "Wi-Fi", zigbee: "Zigbee", zwave: "Z-Wave", thread: "Thread", other: this.t("card.signal_other") }[kind];
  }

  /** The radios the home's devices use. */
  private get radios() {
    const list = this.reception(true);
    return RADIOS.filter((k) => list.some((s) => s.kind === k));
  }

  /** Signal sensors switched off in Home Assistant (counted when the list opens). */
  private _signalsOff = 0;

  /** The devices that tell how well they are received: of the house, or of the rooms the card shows. */
  private reception(all = false): Signal[] {
    if (!this.hass) return [];
    const mine = this.config.rooms?.length ? new Set(this.rooms.map((r) => r.room.areaId)) : null;
    return signals(this.hass).filter((s) => (all || !this.radio || s.kind === this.radio) && (!mine || (s.areaId && mine.has(s.areaId))));
  }

  /** Where each device stands on the plan: its piece, lamp, door or window, camera or robot. */
  private deviceSpots(): Map<string, { levelId: string; at: Vec2; height: number }> {
    const out = new Map<string, { levelId: string; at: Vec2; height: number }>();
    const put = (entity: string | undefined, levelId: string, at: Vec2, height: number) => {
      const own = entity ? this.hass?.entities?.[entity]?.device_id : undefined;
      const device = own ? sameDevice(this.hass!, own) : undefined;
      if (device && !out.has(device)) out.set(device, { levelId, at, height });
    };
    for (const l of this.house?.levels ?? [])
      for (const r of l.rooms) {
        for (const f of r.furniture) put(f.entity, l.id, f.at, this.floorAt(l.id, f.at) + (f.elevation ?? 0) + f.height + 0.1);
        for (const c of r.cameras) put(c.entity, l.id, c.at, this.floorAt(l.id, c.at) + c.height + 0.1);
        for (const d of r.devices) put(d.entity, l.id, d.at, this.floorAt(l.id, d.at) + 0.3);
      }
    for (const l of this.lamps) put(l.entity, l.levelId, l.at, this.lampHeight(l));
    for (const o of this.openings) for (const e of [o.contact, o.tilt, o.lock, o.cover, o.blind]) put(e, o.levelId, o.at, o.top);
    for (const r of this.house?.robots ?? []) put(r.entity, this.house!.levels[r.levelIndex].id, r.dock, 0.25);
    return out;
  }

  /** Per level: the devices' qualities where they stand; those without a place on the plan together, in their room's middle. */
  private signalSamples(list: Signal[]) {
    const out: Record<string, { at: Vec2; value: number }[]> = {};
    const spots = this.deviceSpots();
    for (const s of list) {
      const spot = s.device ? spots.get(s.device) : undefined;
      if (spot && typeof s.quality === "number") (out[spot.levelId] ??= []).push({ at: spot.at, value: s.quality });
    }
    for (const r of this.rooms) {
      if (r.room.kind !== "room" || !r.room.areaId) continue;
      const v = meanQuality(list.filter((s) => s.areaId === r.room.areaId && !(s.device && spots.has(s.device))));
      if (v !== null) (out[r.levelId] ??= []).push({ at: r.point, value: v });
    }
    return out;
  }

  /** The rooms of a floor with a device that tells its signal: the others stay as they are, nothing is known there. */
  private heardRooms(list: Signal[], levelId: string, samples: { at: Vec2 }[]) {
    const heard = new Set(list.filter((s) => typeof s.quality === "number").map((s) => s.areaId));
    return new Set(this.rooms.filter((r) => r.levelId === levelId && ((r.room.areaId && heard.has(r.room.areaId)) || samples.some((s) => pointInPolygon(s.at, r.room.polygon)))).map((r) => r.room.id));
  }

  /**
   * On the plan, while the map shows: the weak devices and those that don't answer, where they
   * stand, with their names (on a phone in the tooltip only), those without a place on the plan
   * counted in their room; on a Thread map every device's part.
   */
  private signalBadges() {
    if (this.config.heatmap !== "signal" || !this.renderer || !this.hass) return [];
    // (the whole house on a phone: too small to say which floor a mark is on; the labels and the list say it)
    if (this._narrow && !this._level && this.floorsOf(this.house).length > 1) return [];
    const spots = this.deviceSpots();
    const { marks, crowds } = this.roomMarks(spots);
    return marks.concat(this.reception().flatMap((s) => {
      const spot = s.device ? spots.get(s.device) : undefined;
      if (!spot || crowds.has(this.roomAt(spot)?.key ?? "") || !(inTrouble(s) || (this.radio === "thread" && s.role)) || (this._level && spot.levelId !== this._level) || !this.renderer!.isLevelVisible(spot.levelId)) return [];
      const p = this.renderer!.project(spot.levelId, spot.at, spot.height);
      const says = s.quality === null ? this.t("card.signal_silent") : s.role ? this.t(`card.signal_role_${s.role}`) : `${s.quality} %`;
      const title = `${this.signalName(s)}: ${says}`;
      return p ? [{ entity: s.entity, ...p, icon: s.role === "router" ? "mdi:router-network" : signalIcon(s.quality), text: this._narrow ? says : `${this.signalName(s)} · ${says}`, title, urgent: s.quality === null, signal: true, open: undefined as (() => void) | undefined }] : [];
    }));
  }

  private roomAt(spot: { levelId: string; at: Vec2 }) {
    return this.rooms.find((r) => r.levelId === spot.levelId && pointInPolygon(spot.at, r.room.polygon));
  }

  /**
   * One mark for several devices of a room, a tap opens the room with its list: for those without
   * a place on the plan, and for all of a room with more than three to mark (`crowds`).
   */
  private roomMarks(spots: ReturnType<HomesliceCard["deviceSpots"]>) {
    const rooms = new Map<string, { placed: Signal[]; loose: Signal[] }>();
    for (const s of this.reception().filter(inTrouble)) {
      const spot = s.device ? spots.get(s.device) : undefined;
      const room = spot ? this.roomAt(spot) : s.areaId ? this.roomOf(s.areaId) : undefined;
      if (!room) continue;
      if (!rooms.has(room.key)) rooms.set(room.key, { placed: [], loose: [] });
      rooms.get(room.key)![spot ? "placed" : "loose"].push(s);
    }
    const crowds = new Set([...rooms].filter(([, r]) => r.placed.length + r.loose.length > 3).map(([key]) => key));
    return {
      crowds,
      marks: [...rooms].flatMap(([key, { placed, loose }]) => {
        const list = crowds.has(key) ? [...placed, ...loose].sort((a, b) => (a.quality ?? -1) - (b.quality ?? -1)) : loose;
        const r = this.rooms.find((x) => x.key === key)!;
        const seen = list.length && (!this._level || r.levelId === this._level) && this.renderer!.isLevelVisible(r.levelId);
        const p = seen ? this.overFloor(r.levelId, r.point, 0.05) : null;
        const text = this.troubles(list);
        return p ? [{ entity: list[0].entity, ...p, icon: signalIcon(list[0].quality), text, title: `${this.roomName(r)}: ${text}`, urgent: list[0].quality === null, signal: true, open: (() => this.openPopup(key)) as (() => void) | undefined }] : [];
      }),
    };
  }

  /** "3 weak · 1 not answering", empty when all is well. */
  private troubles(list: Signal[]) {
    const silent = list.filter((s) => s.quality === null).length;
    const weak = list.filter((s) => s.quality !== null && inTrouble(s)).length;
    return [weak ? this.t("card.signal_count_weak", { count: weak }) : "", silent ? this.t("card.signal_count_silent", { count: silent }) : ""].filter(Boolean).join(" · ");
  }

  /** Moves the signal map's marks off the rooms' labels, the lamp buttons and each other. */
  private keepClear<T extends { x: number; y: number; text: string }>(marks: T[]): T[] {
    type Box = { x: number; y: number; w: number; h: number };
    const taken: Box[] = [
      ...(this.labelsHidden ? [] : this._labels).map((l) => ({ x: l.x, y: l.y, w: 100, h: l.hasLights ? 78 : 40 })),
      ...this._lampButtons.map((b) => ({ x: b.x, y: b.y, w: 34, h: 34 })),
    ];
    const free = (b: Box) => taken.every((o) => Math.abs(o.x - b.x) >= (o.w + b.w) / 2 || Math.abs(o.y - b.y) >= (o.h + b.h) / 2);
    return marks.map((m) => {
      const box = { x: m.x, y: m.y, w: Math.min(200, m.text.length * 6.5 + 34), h: 26 };
      // (the nearest free place above or below; none: where it is)
      const dy = [0, -30, 30, -58, 58, -86, 86].find((d) => free({ ...box, y: box.y + d })) ?? 0;
      taken.push({ ...box, y: box.y + dy });
      return { ...m, y: m.y + dy };
    });
  }

  /** The routers and access points placed on the plan (their piece linked to any entity of theirs), with the devices on each. */
  private placedAccessPoints() {
    const hass = this.hass;
    if (!hass || this.config.heatmap !== "signal" || (this.radio && this.radio !== "wifi")) return [];
    return (this.house?.levels ?? []).flatMap((l) =>
      l.rooms.flatMap((r) =>
        r.furniture.flatMap((f) => {
          const device = f.entity && /^modern:(wifi_router|access_point)$/.test(f.model ?? "") ? hass.entities?.[f.entity]?.device_id : undefined;
          return device ? [{ levelId: l.id, f, entity: f.entity!, device, clients: clientsOf(hass, device), online: apOnline(hass, device) }] : [];
        }),
      ),
    );
  }

  private accessPointBadges() {
    return this.placedAccessPoints().flatMap((a) => {
      if ((this._level && a.levelId !== this._level) || !this.renderer!.isLevelVisible(a.levelId)) return [];
      const p = this.overFloor(a.levelId, a.f.at, (a.f.elevation ?? 0) + a.f.height + 0.1);
      const text = !a.online ? this.t("card.signal_silent") : a.clients === null ? "" : this.t("card.signal_devices", { count: a.clients });
      return p && text ? [{ entity: a.entity, ...p, icon: "mdi:router-wireless", text, title: `${this.entityName(a.entity)}: ${text}`, urgent: !a.online, signal: true, open: undefined as (() => void) | undefined }] : [];
    });
  }

  /** The device's name (its signal sensor's without one). */
  private signalName(s: Signal) {
    // (the sensor's own device: the router may have another entry for it, by its host name)
    const own = this.hass?.entities?.[s.entity]?.device_id;
    const d = own ? this.hass?.devices?.[own] : undefined;
    return d?.name_by_user || d?.name || this.entityName(s.entity);
  }

  private openSignal() {
    this._popup = { key: "signal", name: this.t("card.signal"), signal: true, sections: [] };
    // many integrations add these sensors switched off: say how many wait (their ids are all there is)
    // (only admins can switch them on)
    if (!this.hass?.user?.is_admin) return;
    void this.hass
      .callWS<(Parameters<typeof looksLikeSignal>[0] & { disabled_by: string | null })[]>({ type: "config/entity_registry/list" })
      .then((list) => {
        this._signalsOff = list.filter((e) => e.disabled_by && looksLikeSignal(e)).length;
        this.requestUpdate();
      })
      .catch(() => undefined);
  }

  /** The button to the list, below the house while the map shows: what is weak or silent. */
  private renderSignalChip() {
    if (this.config.heatmap !== "signal" || !this.house) return nothing;
    const list = this.reception();
    const silent = list.filter((s) => s.quality === null).length;
    const weak = list.filter((s) => s.quality !== null && inTrouble(s)).length;
    const state = !list.length
      ? this.t("card.signal_none")
      : this.troubles(list) || this.t("card.signal_good");
    return html`<div class="summary"><button class="badge signal-chip" style="--badge-color:${silent ? "var(--error-color, #db4437)" : weak ? this.steps.signal[1]?.color : "inherit"}" title=${this.t("card.signal")} @click=${() => this.openSignal()}>
      <ha-icon icon=${silent ? "mdi:signal-off" : "mdi:signal"}></ha-icon>
      <span class="info"><span class="badge-name">${this.t("card.signal")}${this.radio ? ` · ${this.radioName(this.radio)}` : ""}</span><span class="badge-state">${state}</span></span>
      ${this.radio === "thread" ? nothing : html`<span class="signal-scale" aria-hidden="true">${this.steps.signal.map((x) => html`<i style="background:${x.color ?? "none"}"></i>`)}</span>`}
    </button></div>`;
  }

  /** Devices with their reception, a tap shows Home Assistant's details (its history). */
  private renderSignals(list: Signal[]) {
    const color = (s: Signal) => (s.quality === undefined ? "inherit" : s.quality === null ? "var(--error-color, #db4437)" : (stepColor(s.quality, this.steps.signal) ?? "inherit"));
    const points = new Map(accessPoints(this.hass!).map((a) => [a.key, a.name]));
    const text = (s: Signal) => {
      const st = this.hass!.states[s.entity];
      const unit = String(st?.attributes.unit_of_measurement ?? "");
      return s.quality === null ? this.t("card.signal_silent") : s.role ? this.t(`card.signal_role_${s.role}`) : unit && unit !== "%" ? `${st.state.replace("-", "−")}\u00a0${unit}` : "";
    };
    return html`<div class="signals">
      ${list.map(
        (s) => html`<button data-signal=${s.entity} style="--signal:${color(s)}" @click=${() => {
          this.closePopup();
          this.moreInfo(s.entity);
        }}>
          <ha-icon icon=${s.role === "router" ? "mdi:router-network" : signalIcon(s.quality)}></ha-icon>
          <span class="who">${this.signalName(s)}<small>${[s.areaId ? this.hass!.areas?.[s.areaId]?.name : "", text(s), s.ap ? points.get(s.ap) : "", s.band].filter(Boolean).join(" · ")}</small></span>
          ${typeof s.quality === "number" ? html`<strong>${s.quality} %</strong>` : nothing}
        </button>`,
      )}
    </div>`;
  }

  /** In a room's panel while the map shows: its devices, the weakest first. */
  private renderRoomSignals(areas: string[]) {
    const list = this.reception().filter((s) => s.areaId && areas.includes(s.areaId));
    return list.length ? html`<section><h3>${this.t("card.signal")}</h3>${this.renderSignals(list)}</section>` : nothing;
  }

  /** The signal list: what doesn't answer, what is weak, the rest; and what to do when nothing tells its signal. */
  private renderSignalPopup() {
    const all = this.reception(true);
    const kinds = this.radios;
    const list = this.reception();
    const groups = [
      ["card.signal_silent", list.filter((s) => s.quality === null)],
      ["card.signal_weak", list.filter((s) => s.quality !== null && inTrouble(s))],
      ["card.signal_rest", list.filter((s) => typeof s.quality === "number" && !inTrouble(s))],
      ["card.signal_mesh", list.filter((s) => s.quality === undefined)],
    ] as const;
    // (a card of some rooms: their devices only)
    const points = this.config.rooms?.length ? [] : accessPoints(this.hass!);
    const off = this._signalsOff
      ? html`<p class="signal-hint">${this.t("card.signal_off", { count: this._signalsOff })}</p>
          <div class="menu-row"><button class="signal-entities" @click=${() => {
            this.closePopup();
            history.pushState(null, "", "/config/entities");
            window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
          }}><ha-icon icon="mdi:open-in-new"></ha-icon>${this.t("card.signal_entities")}</button></div>`
      : nothing;
    return html`<div class="menu">
        ${kinds.length > 1
          ? html`<div class="menu-row" role="group" aria-label=${this.t("card.signal_radio")}>
              ${([null, ...kinds] as const).map((k) => html`<button data-radio=${k ?? "all"} aria-pressed=${this.radio === k} @click=${() => this.pickRadio(k)}>${k ? this.radioName(k) : this.t("card.signal_all")}</button>`)}
            </div>`
          : nothing}
        ${all.length ? nothing : html`<p class="signal-hint">${this.t("card.signal_none_hint")}</p>`}
        ${all.length ? nothing : off}
      </div>
      <div class="menu-body">${groups.map(([title, of]) => (of.length ? html`<h3>${this.t(title)} (${of.length})</h3>${title === "card.signal_mesh" ? html`<p class="signal-hint mesh">${this.t("card.signal_mesh_hint")}</p>` : nothing}${this.renderSignals(of)}` : nothing))}
        ${points.length && (!this.radio || this.radio === "wifi")
          ? html`<h3>${this.t("card.signal_aps")} (${points.length})</h3>
              <div class="signals">${points.map((a) => html`<div class="point"><ha-icon icon="mdi:router-wireless"></ha-icon><span class="who">${a.name}</span><strong>${this.t("card.signal_devices", { count: a.clients })}</strong></div>`)}</div>`
          : nothing}
        ${all.length && this._signalsOff ? html`<div class="menu">${off}</div>` : nothing}</div>`;
  }

  /** Where an entity is drawn: its piece, its door or window, its lamp, else its room's middle. */
  private entitySpot(entity: string): { levelId: string; at: Vec2; height: number } | null {
    if (!this.house || !this.hass) return null;
    for (const level of this.house.levels)
      for (const room of level.rooms) {
        const f = room.furniture.find((x) => x.entity === entity);
        if (f) return { levelId: level.id, at: f.at, height: this.floorAt(level.id, f.at) + (f.elevation ?? 0) + f.height + 0.05 };
      }
    const o = this.openings.find((x) => x.cover === entity || x.contact === entity || x.lock === entity);
    if (o) return { levelId: o.levelId, at: o.at, height: o.top };
    const lamp = this.lamps.find((l) => l.entity === entity);
    if (lamp) return { levelId: lamp.levelId, at: lamp.at, height: this.lampHeight(lamp) };
    const where = whereIs(this.house, this.hass, entity, this.openings);
    const room = where?.roomId ? this.rooms.find((r) => r.key === `${where.levelId}/${where.roomId}`) : undefined;
    return room ? { levelId: room.levelId, at: room.point, height: this.floorAt(room.levelId, room.point) + 0.4 } : null;
  }

  /** The card's rules that match now, placed where their entities are. */
  private ruleMarks() {
    if (!this.renderer || !this.hass || !this.config.rules?.length) return [];
    return this.config.rules.flatMap((r, i) => {
      if (!(r.ring || r.icon || r.text) || !ruleMatches(this.hass!, r)) return [];
      const spot = this.entitySpot(r.entity);
      if (!spot || (this._level && spot.levelId !== this._level) || !this.renderer!.isLevelVisible(spot.levelId)) return [];
      const p = this.renderer!.project(spot.levelId, spot.at, spot.height);
      if (!p) return [];
      const ring = r.ring ? (typeof r.ring === "string" ? r.ring : this.config.accent || "var(--primary-color, #03a9f4)") : null;
      return [{ key: `rule-${i}`, entity: r.entity, x: p.x, y: p.y, ring, icon: r.icon, text: ruleText(this.hass!, r) }];
    });
  }

  /** What needs attention now, most urgent first, each with where it is. */
  private warnings() {
    if (!this.house || !this.hass) return [];
    const hass = this.hass;
    const out: { icon: string; text: string; where: { levelId: string; roomId?: string }; urgent: boolean }[] = [];
    for (const r of this.alarmRooms)
      for (const a of hardAlerts(this.roomSensors(r.room, r.levelId).alerts))
        out.push({ icon: alertIcon(a), text: `${this.t(`card.alert_${a}` as StringKey)} · ${this.roomName(r)}`, where: { levelId: r.levelId, roomId: r.room.id }, urgent: true });
    const alarm = alarmTriggered(hass);
    for (const o of this.openings) {
      const where = { levelId: o.levelId, roomId: o.room };
      if (o.lock && hass.states[o.lock]?.state === "jammed") out.push({ icon: "mdi:lock-alert", text: this.t("card.lock_jammed"), where, urgent: true });
      const c = o.contact ? hass.states[o.contact] : undefined;
      if (o.contact && (!c || c.state === "unavailable" || c.state === "unknown")) out.push({ icon: "mdi:access-point-off", text: this.t("card.sensor_silent", { name: this.entityName(o.contact) }), where, urgent: false });
      else if (alarm && (o.contact || o.tilt) && windowState(hass, o.contact, o.tilt).state !== "closed")
        out.push({ icon: "mdi:alarm-light", text: this.t(windowState(hass, o.contact, o.tilt).state === "tilted" ? "card.alarm_tilted" : "card.alarm_open", { name: this.entityName((o.contact ?? o.tilt)!) }), where, urgent: true });
    }
    this.house.robots.forEach((r, i) => {
      const items = this.robotNeeds[i] ?? [];
      const level = this.house!.levels[r.levelIndex];
      if (items.length && level) out.push({ icon: "mdi:robot-vacuum-alert", text: `${this.entityName(r.entity)}: ${items.join(", ")}`, where: { levelId: level.id }, urgent: false });
    });
    return out.sort((a, b) => Number(b.urgent) - Number(a.urgent));
  }

  private renderWarnings() {
    const list = this.warnings();
    if (!list.length) return nothing;
    const shown = list.slice(0, 3);
    return html`<div class="warnings ${this.powerOut ? "below" : ""}" role="list" aria-label=${this.t("card.warnings")}>
      ${shown.map(
        (w) => html`<button role="listitem" class=${w.urgent ? "urgent" : ""} @click=${() => void this.showEvent(w.where, w.text)}>
          <ha-icon icon=${w.icon}></ha-icon><span>${w.text}</span>
        </button>`,
      )}
      ${list.length > shown.length ? html`<span class="more">+${list.length - shown.length}</span>` : nothing}
    </div>`;
  }

  // ----- the labels button -----

  /** This device's choice for the room labels (`toggle`): shown, hidden, or not chosen yet. */
  private _labelsChoice: boolean | null = null;
  /** A narrow card (a phone): labels start hidden there. */
  private _narrow = false;

  private labelsKey() {
    return `homeslice-labels:${this.config.house ?? "home"}`;
  }

  private savedLabels(): boolean | null {
    try {
      const v = localStorage.getItem(this.labelsKey());
      return v === null ? null : v === "1";
    } catch {
      return null;
    }
  }

  /** Whether the rooms' labels are hidden (those of rooms with an alert still show). */
  get labelsHidden() {
    const mode = this.config.room_labels;
    if (mode === "hide") return true;
    if (mode !== "toggle") return false;
    return !(this._labelsChoice ?? !this._narrow);
  }

  private toggleLabels() {
    const on = !this.labelsHidden;
    this._labelsChoice = !on;
    try {
      localStorage.setItem(this.labelsKey(), on ? "0" : "1");
    } catch {
      // private mode: until the page reloads
    }
  }

  private renderLabelsToggle() {
    if (this.config.room_labels !== "toggle" || this._walking) return nothing;
    const on = !this.labelsHidden;
    return html`<button class="labels-toggle ${on ? "on" : ""}" title=${this.t("card.labels_toggle")} aria-label=${this.t("card.labels_toggle")} aria-pressed=${on}
      @click=${() => this.toggleLabels()}><ha-icon icon=${on ? "mdi:label-outline" : "mdi:label-off-outline"}></ha-icon></button>`;
  }

  // ----- the roof button -----

  private roofKey() {
    return `homeslice-roof:${this.config.house ?? "home"}`;
  }

  /** This device's choice for the roof (toggle modes), or null. */
  private savedRoof(): boolean | null {
    try {
      const v = localStorage.getItem(this.roofKey());
      return v === null ? null : v === "1";
    } catch {
      return null;
    }
  }

  private get hasRoofButton() {
    return !!this.config.roof?.startsWith("toggle") && !this.plan && !this._walking && !this.config.rooms?.length;
  }

  private toggleRoof() {
    const on = !!this.view.roof;
    try {
      localStorage.setItem(this.roofKey(), on ? "0" : "1");
    } catch {
      // private mode: until the page reloads
    }
    this.setConfig(this.baseConfig);
    if (!this.savedRoof() === on) this.view.roof = !on;
    this.hass = this.hass;
  }

  private renderRoofToggle() {
    if (!this.hasRoofButton) return nothing;
    const on = !!this.view.roof;
    return html`<button class="roof-toggle ${on ? "on" : ""}" title=${this.t("card.roof_toggle")} aria-label=${this.t("card.roof_toggle")} aria-pressed=${on}
      @click=${() => this.toggleRoof()}><ha-icon icon=${on ? "mdi:home-roof" : "mdi:home-outline"}></ha-icon></button>`;
  }

  /** The weather's temperature and humidity outside, if the card has a weather entity. */
  private outsideAir() {
    const a = this.weather ? this.hass?.states[this.weather]?.attributes : undefined;
    return typeof a?.temperature === "number" && typeof a?.humidity === "number" ? { temperature: a.temperature, humidity: a.humidity } : null;
  }

  /** A tap on a door's lock: locks it, or unlocks it (the card's own action first). */
  private useLock(entity: string) {
    if (this.ownAction(entity, "tap")) return;
    const s = this.hass?.states[entity]?.state;
    if (!s || s === "unavailable") return this.moreInfo(entity);
    this.noteToggle(entity);
    void this.hass!.callService("lock", s === "locked" ? "unlock" : "lock", {}, { entity_id: entity });
  }

  /** A warning sign at each robot's dock that needs something, listing what. */
  private dockAlerts() {
    if (!this.house || !this.renderer) return [];
    return this.house.robots.flatMap((r, i) => {
      const items = this.robotNeeds[i] ?? [];
      const level = this.house!.levels[r.levelIndex];
      if (!items.length || !level || (this._level && level.id !== this._level) || !this.renderer!.isLevelVisible(level.id)) return [];
      const p = this.overFloor(level.id, r.dock, 0.25);
      return p ? [{ key: `dock-${r.index}`, entity: r.entity, x: p.x + 16, y: p.y - 16, items }] : [];
    });
  }

  /** Robots: name, what they do and their battery, above them. */
  private robotLabels() {
    if (!this.house || !this.renderer || !this.hass || this._walking) return [];
    return this.house.robots.flatMap((r, i) => {
      if (this._level && this.house!.levels[r.levelIndex]?.id !== this._level) return [];
      const p = this.renderer!.projectRobot(`robot-${r.index}`);
      const reading = this.robotReadings[i];
      if (!p || !reading) return [];
      const s = this.hass!.states[r.entity];
      const name = r.name ?? entityName(this.hass, s) ?? r.entity;
      const format = (this.hass as unknown as { formatEntityState?: (s: unknown) => string }).formatEntityState;
      const state = s ? (format ? format(s) : s.state) : "";
      return [{ key: `robot-${r.index}`, entity: r.entity, ...p, name, battery: reading.battery, text: `${state}${reading.battery !== null ? ` · ${Math.round(reading.battery)} %` : ""}${reading.unsure ? ` · ${this.t("card.robot_unsure")}` : ""}`, color: ROBOT_COLORS[reading.status], icon: r.kind === "lawn_mower" ? "mdi:robot-mower" : "mdi:robot-vacuum" }];
    });
  }

  /** One more reading for a callout: a short name and the value with its unit ("COP 3.8"). */
  private detailText(d: { entity: string; name?: string }, owner: string): string {
    const st = this.hass?.states[d.entity];
    if (!st || st.state === "unavailable" || st.state === "unknown") return "";
    const n = Number(st.state);
    const unit = (st.attributes.unit_of_measurement as string | undefined) ?? "";
    const value = Number.isFinite(n) ? formatNumber(this.hass?.locale, n, Number.isInteger(n) ? 0 : 1) : st.state;
    // the sensor's name without the device's ("Heat pump COP" on the heat pump: "COP")
    let name = d.name ?? entityName(this.hass, st) ?? "";
    if (!d.name && owner && name.toLowerCase().startsWith(owner.toLowerCase())) name = name.slice(owner.length).trim();
    return `${name ? `${name} ` : ""}${value}${unit ? (unit === "%" ? unit : ` ${unit}`) : ""}`;
  }

  private energyLabels(): EnergyLabel[] {
    if (!this.config.energy || !this.house || !this.renderer || !this.hass) return [];
    const out: EnergyLabel[] = [];
    this.house.energy.forEach((e, i) => {
      if (e.kind === "inverter") return;
      const key = `energy-${e.index}`;
      if (this._level && e.levelIndex !== null && this.house!.levels[e.levelIndex]?.id !== this._level) return;
      const p = this.renderer!.projectEnergy(key);
      if (!p) return;
      const r = this.energyReadings[i] ?? { power: null, soc: null, flow: null };
      const name = e.name ?? (e.kind === "device" ? (entityName(this.hass, this.hass!.states[e.power ?? ""]) ?? e.power ?? "") : this.t(`card.energy_${e.kind}` as StringKey));
      // which way it flows, in words
      const still = r.power === null || Math.abs(r.power) < 10;
      const state =
        still ? "" : e.kind === "battery" ? this.t(r.power! > 0 ? "card.energy_discharging" : "card.energy_charging") : e.kind === "grid" ? this.t(r.power! > 0 ? "card.energy_import" : "card.energy_export") : "";
      const details = e.details.map((d) => this.detailText(d, name)).filter(Boolean);
      const text = [`${e.kind === "battery" && r.soc !== null ? `${Math.round(r.soc)} % · ` : ""}${formatPower(r.power === null ? null : Math.abs(r.power), this.hass?.locale)}`, ...details].join(" · ");
      out.push({ key, kind: e.kind, ...p, mx: p.x, my: p.y, place: "above", icon: ENERGY_ICONS[e.kind] ?? ENERGY_ICONS.device, name: state ? `${name} · ${state}` : name, text });
    });
    // the whole house: callouts beside it, so labels never cover other floors
    const wrap = this.renderRoot.querySelector<HTMLElement>(".wrap");
    if (!this._level && wrap) return calloutLayout(out, this.renderer.screenBounds(), { width: wrap.clientWidth, height: wrap.clientHeight });
    // one floor: next to their markers; labels close together are stacked upwards
    const placed: EnergyLabel[] = [];
    for (const l of [...out].sort((a, b) => b.y - a.y)) {
      while (placed.some((q) => Math.abs(q.x - l.x) < 150 && Math.abs(q.y - l.y) < LABEL_STEP)) l.y -= LABEL_STEP + 2;
      placed.push(l);
    }
    return out;
  }

  // ----- live state -----

  /** Applies lights, covers and contacts; redraws only when something actually changed. */
  private syncStates() {
    if (!this.hass || !this.renderer || !this.house) return;
    // time travel: the house as it was then
    const hass: Hass = this._replay ? { ...this.hass, states: statesAt(this.hass, this._replay.history, this._replay.t) } : this.hass;
    if (!this._replay) this.followEvents(hass);
    // (it keeps its own key: redrawn when the day, the sun's place or the house changes)
    this.updateSunPath(hass);
    this.syncLamps(hass);
    // (light tiles and neon signs shine on their wall: they don't light the room's floor)
    const accents = new Set(this.rooms.flatMap((r) => r.room.furniture.flatMap((f) => (f.entity && isAccentLight(f.model) ? [f.entity] : []))));
    const lights = this.rooms.map((r) => lightsLook(hass, this.partLights(r).filter((e) => !accents.has(e))));
    const lamps = this.lamps.map((l) => lightsLook(hass, [l.entity]));
    const inverted = new Set(this.house.invertedCovers);
    const covers = this.openings.map((o) => (o.cover ? coverOpen(hass, o.cover, inverted.has(o.cover)) : null));
    // inside blinds: how far up, and their slats' tilt (HA: 100 level, 0 shut)
    const blinds = this.openings.map((o) => {
      if (!o.blind) return null;
      const tilt = hass.states[o.blind]?.attributes.current_tilt_position;
      return [coverOpen(hass, o.blind, inverted.has(o.blind)), typeof tilt === "number" ? tilt / 100 : null] as const;
    });
    // doors and windows: closed, tilted or open (and a motorised window how far)
    const contacts = this.openings.map((o) => (o.contact || o.tilt ? windowState(hass, o.contact, o.tilt) : null));
    // outside venetian blinds: their slats' tilt (HA: 100 level, 0 shut)
    const coverTilts = this.openings.map((o) => {
      const tilt = o.cover && o.coverStyle === "venetian" ? hass.states[o.cover]?.attributes.current_tilt_position : undefined;
      return typeof tilt === "number" ? tilt / 100 : null;
    });
    // the doors' locks, whether their contacts still report, and an alarm going off
    const doorNotes = [alarmTriggered(hass), ...this.openings.map((o) => [o.lock && hass.states[o.lock]?.state, o.contact && hass.states[o.contact]?.state, o.contact && this.config.sensor_timeout ? hass.states[o.contact]?.last_updated : null])];
    const values = this.rooms.map((r) => this.roomValues(r));
    // lux readings, rounded so small changes don't redraw (outside, the sun does it)
    const lux = this.rooms.map((r) => (this.config.lux && r.room.kind === "room" ? roomReading(hass, r.room, "illuminance") : null)).map((v) => (v === null ? null : Math.round(daylight(v) * 20) / 20));
    // an alarm turns the room's floor red, over its lights
    const sensors = this.rooms.map((r) => this.roomSensors(r.room, r.levelId));
    sensors.forEach((s, i) => {
      // (an open window in the rain is a note, not an alarm: no red room)
      if (hardAlerts(s.alerts).length) lights[i] = { rgb: [255, 40, 30], brightness: 1 };
    });
    const awnings = this.rooms.map((r) => (r.room.awning ? coverOpen(hass, r.room.awning, inverted.has(r.room.awning)) : null));
    const devices = this.devices.map((entity) => deviceLook(hass, entity, inverted.has(entity)));
    // roof windows: how far their shutters are down, whether they are open
    // (keys: the house's roof 0…, a roof level's part n: n × 100 + index)
    const roofLevel = this.house.levels.find((l) => l.kind === "roof");
    const roofWindowList = [
      ...(roofLevel ? roofLevel.roofs.flatMap((p, n) => p.windows.map((w, i) => [(n + 1) * 100 + i, w] as const)) : this.house.roof.windows.map((w, i) => [i, w] as const)),
      // the rooms' own roof windows (10000 on, in the house's order, as the renderer counts them)
      ...this.house.levels.flatMap((l) => l.rooms.flatMap((r) => r.roofWindows ?? [])).map((w, i) => [10000 + i, w] as const),
    ];
    const roofWindows = roofWindowList.map(([key, w]) => [key, w.cover ? 1 - (coverOpen(hass, w.cover, inverted.has(w.cover)) ?? 1) : 0, w.contact ? contactOpen(hass, w.contact) : false] as const);
    const energyDetails = this.config.energy ? this.house.energy.flatMap((e) => e.details.map((d) => hass.states[d.entity]?.state)) : [];
    // rain, snow or fog around the house, from the card's weather entity
    const weather = this.weather && this.config.weather_effects !== false ? weatherEffect(hass.states[this.weather]?.state) : null;
    const badges = this.config.badges === false ? [] : this.house.levels.flatMap((l) => l.rooms.flatMap((r) => r.furniture.map((f) => [f.entity ? JSON.stringify(pieceBadge(hass, f.entity, this.pieceTags(f))) : null, ...(f.readings ?? []).map((e) => [hass.states[e]?.state, pieceBadge(hass, e)?.vars?.time])])));
    // underfloor heating: a climate entity heating, or a valve/switch/sensor on
    const underfloor = [...new Set(this.rooms.map((r) => r.room.underfloor).filter((e): e is string => !!e))].map((entity) => {
      const look = deviceLook(hass, entity);
      return [entity, this.config.heating === true && !!look && look.on && (entity.startsWith("climate.") || entity.startsWith("water_heater.") ? look.active && look.tone === "heat" : look.active || look.on)] as const;
    });
    const cameras = this.house.levels.flatMap((l) => l.rooms.flatMap((r) => r.cameras.map((c) => [c.entity, !!c.motion && hass.states[c.motion]?.state === "on"] as const)));
    this.energyReadings = this.config.energy ? this.house.energy.map((e) => readEnergy(hass, e, this.energyPrefs)) : [];
    this.pollRobots(hass);
    this.robotReadings = this.house.robots.map((r) => readRobot(hass, r));
    this.robotNeeds = this.house.robots.map((r) => robotAlerts(hass, r.entity));
    // a robot's map picture on its floor while it is out (the cleaned area growing)
    const robotMaps = this.house.robots.map((r) => {
      const pic = r.map && hass.states[r.map.entity];
      const out = ["active", "returning", "paused"].includes(robotStatus(hass.states[r.entity]?.state));
      const url = pic?.attributes.entity_picture;
      if (!r.map || !out || typeof url !== "string" || ["unknown", "unavailable"].includes(pic!.state)) return null;
      // (the picture's address may stay the same while it changes)
      return `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(pic!.state)}`;
    });
    // the real sun, turned into the plan's directions; rounded so it redraws now and then, not always
    const sun = this.config.sun !== false ? hass.states["sun.sun"]?.attributes : undefined;
    const sunAt = typeof sun?.azimuth === "number" && typeof sun?.elevation === "number" ? [Math.round(sun.azimuth - this.house.north), Math.round(sun.elevation)] : null;
    // the look: auto follows the sun (night while it is below the horizon)
    const look: Look =
      this.config.look === "white" || this.config.look === "blueprint" || this.config.look === "night"
        ? this.config.look
        : this.config.look === "auto" && hass.states["sun.sun"]?.state === "below_horizon"
          ? "night"
          : "day";
    // (devices stand somewhere in a room: their colours lie round them unless the card says rooms)
    const smooth = (this.config.heatmap_style ?? (this.config.heatmap === "signal" ? "smooth" : "rooms")) === "smooth";
    const reception = this.config.heatmap === "signal" ? this.reception() : null;
    const points = this.placedAccessPoints().map((a) => [a.device, a.clients, a.online]);
    // (only what shows on the plan: readings jump about all the time)
    const weak = reception?.filter((x) => inTrouble(x) || x.role).map((x) => [x.entity, x.quality, x.role]);
    const heat = this.rooms.map((r) => {
      const kind = this.config.heatmap;
      const v = !kind || r.room.kind !== "room" ? null : reception ? (r.room.areaId ? meanQuality(reception.filter((x) => x.areaId === r.room.areaId)) : null) : roomReading(hass, r.room, kind);
      return v === null || !kind ? null : smooth ? v : stepColor(v, this.steps[kind] ?? []);
    });
    // smooth: each level's readings where they are (room middles, placed sensors), spread across its floors
    const fields = !smooth || !this.config.heatmap ? null : reception ? this.signalSamples(reception) : this.heatSamples(hass, this.config.heatmap, heat as (number | null)[]);
    // pieces there only while an entity is on (a guest bed) or in a season (the Christmas tree), or both
    const today = new Date();
    const south = (hass.config?.latitude ?? 0) < 0;
    const conditions = new Map(this.house.levels.flatMap((l) => l.rooms.flatMap((r) => r.furniture.flatMap((f) => (conditionKey(f) ? [[conditionKey(f)!, f] as const] : [])))));
    const shownWhen = [...conditions].map(
      ([key, f]) =>
        [key, (!f.visibleWhen || ["on", "home", "open", "playing", "active"].includes(hass.states[f.visibleWhen]?.state ?? "")) && (!f.visibleDuring || inSeason(f.visibleDuring, today, south))] as const,
    );
    const ruleHits = (this.config.rules ?? []).map((r) => ruleMatches(hass, r));
    const ruleTexts = (this.config.rules ?? []).map((r, i) => (ruleHits[i] ? ruleText(hass, r) : ""));
    const signature = JSON.stringify([look, this.config.accent, this.config.lamp_brightness, this.config.sun_brightness, lux, heat, fields, weak, points, ruleHits, ruleTexts, shownWhen, lights, lamps, covers, coverTilts, blinds, contacts, doorNotes, values, sensors, awnings, devices, roofWindows, underfloor, badges, energyDetails, weather, this.placedPeople(hass).map((p) => [p.key, p.levelId, p.at]), this.weather ? hass.states[this.weather]?.attributes.temperature : null, cameras, this.energyReadings, this.robotReadings, this.robotNeeds, robotMaps, sunAt, this.snowDepth ? hass.states[this.snowDepth]?.state : null]);
    if (signature === this.stateSignature) return;
    this.stateSignature = signature;
    this.lamps.forEach((l, i) => this.renderer!.setLamp(l.entity, lamps[i]));
    this.devices.forEach((entity, i) => this.renderer!.setDevice(entity, devices[i]));
    // rules: the last matching one with a colour tints the entity's pieces
    const tints = new Map<string, string | null>();
    (this.config.rules ?? []).forEach((r, i) => {
      if (!tints.has(r.entity)) tints.set(r.entity, null);
      if (r.color && ruleHits[i]) tints.set(r.entity, r.color);
    });
    for (const [entity, color] of tints) this.renderer.setEntityTint(entity, color);
    for (const [entity, on] of shownWhen) this.renderer.setShownWhen(entity, on);
    for (const [entity, heating] of underfloor) this.renderer.setUnderfloor(entity, heating);
    for (const [key, closed, open] of roofWindows) this.renderer.setRoofWindow(key, closed, open);
    for (const [entity, moving] of cameras) this.renderer.setCameraMotion(entity, moving);
    this.renderer.setLook(look, this.config.accent || undefined);
    this.renderer.setWeather(weather);
    this.renderer.setSnow(this.snowDepth ? snowMetres(hass.states[this.snowDepth]) : null);
    this.renderer.setPeople(this.placedPeople(hass));
    this.renderer.setBrightness(this.config.lamp_brightness, this.config.sun_brightness);
    this.renderer.setSun(sunAt?.[0] ?? null, sunAt?.[1] ?? null);
    this.house.robots.forEach((r, i) => this.renderer!.setRobotState(`robot-${r.index}`, this.robotReadings[i].at, ROBOT_COLORS[this.robotReadings[i].status], this.robotReadings[i].unsure));
    this.house.robots.forEach((r, i) => this.renderer!.setRobotMap(`robot-${r.index}`, robotMaps[i] && r.map ? { url: robotMaps[i]!, ...r.map } : null));
    if (this.config.energy) this.renderer.setFlows(Object.fromEntries(this.house.energy.map((e, i) => [`energy-${e.index}`, this.energyReadings[i]?.flow ?? null])));
    this.rooms.forEach((r, i) => {
      this.renderer!.setRoomLight(r.levelId, r.room.id, lights[i]);
      this.renderer!.setRoomDaylight(r.levelId, r.room.id, lux[i]);
      this.renderer!.setRoomTint(r.levelId, r.room.id, smooth ? null : (heat[i] as string | null), !!this.config.heatmap && r.room.kind === "room");
      if (r.room.awning) this.renderer!.setAwning(r.levelId, r.room.id, awnings[i]);
    });
    const kind = this.config.heatmap;
    for (const l of this.house.levels) this.renderer.setHeatField(l.id, fields?.[l.id] ?? null, (v) => (kind ? stepBlend(v, this.steps[kind] ?? []) : [0, 0, 0, 0]), reception && fields?.[l.id] ? this.heardRooms(reception, l.id, fields[l.id]) : undefined);
    this.openings.forEach((o, i) => {
      this.renderer!.setCover(o.id, covers[i]);
      if (blinds[i]) this.renderer!.setBlind(o.id, blinds[i]![0], blinds[i]![1]);
      if (o.coverStyle === "venetian") this.renderer!.setCoverTilt(o.id, coverTilts[i]);
      const w = contacts[i];
      this.renderer!.setContact(o.id, !!w && w.state !== "closed", { tilted: w?.state === "tilted", fully: !!w?.known && w.state === "open", amount: w?.amount });
    });
    this.animateFlows();
    this.scheduleDraw();
  }

  // ----- robots whose position a service answers -----

  /**
   * Robots with a position service: asked every 2 s while out (cleaning, returning), once
   * otherwise; each answer redraws.
   */
  private pollRobots(hass: Hass) {
    const robots = (this.house?.robots ?? []).filter((r) => r.position?.service);
    const out = robots.some((r) => ["active", "returning", "paused"].includes(robotStatus(hass.states[r.entity]?.state)));
    const ask = () => {
      if (!this.hass) return;
      for (const r of robots)
        void pollPosition(this.hass, r.position!.entity, r.position!.service!).then((at) => {
          if (at) {
            this.stateSignature = "";
            this.syncStates();
          }
        });
    };
    // the first answer for each robot, even docked
    if (robots.some((r) => !polledPositions.has(r.position!.entity)) && !this.polledOnce) {
      this.polledOnce = true;
      ask();
    }
    if (out && !this.pollTimer) this.pollTimer = window.setInterval(ask, 2000);
    else if (!out && this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = 0;
      ask(); // where it ended up
    }
  }

  // ----- following events -----

  private onTouch = (e: Event) => {
    // a touch beside an open list closes it
    if (this._openGroup !== null && !e.composedPath().some((x) => (x as HTMLElement).dataset?.group === String(this._openGroup))) this.closeGroup(false);
    this.lastTouch = Date.now();
    this.idleSince = this.lastTouch;
    this.atHome = false;
    this.stopOrbit();
  };

  // ----- wall tablets: idle return, night, slow orbit, clock -----

  private idleSince = Date.now();
  /** The start view is showing (nothing to return to). */
  private atHome = true;
  private kioskTimer = 0;
  private orbitTimer = 0;
  private _night = false;
  private _clock = "";

  private get kiosk() {
    const c = this.config;
    return !!(c.idle_return || c.night || c.idle_orbit || c.clock);
  }

  private kioskTick = () => {
    const c = this.config;
    const idle = Date.now() - this.idleSince;
    if (c.idle_return && !this.atHome && idle > c.idle_return * 1000 && !this.transitioning) void this.returnHome();
    if (c.idle_orbit && !this.orbitTimer && idle > (c.idle_return ?? 60) * 1000 + 3000 && this.atHome && !this._event && !this._popup && this.quality !== "low") this.startOrbit();
    this._night = isNight(c.night, this.hass, new Date());
    if (c.clock) this._clock = clockText(this.hass, new Date());
  };

  /** Back to the start view at once, whatever is shown (asked for by an action). */
  private async goHome() {
    if (this._walking) await this.stopWalk();
    clearTimeout(this.eventTimer);
    this._event = null;
    this.eventReturn = undefined;
    this._search = null;
    // (what was for a while goes with the rest)
    this.asked = { ...this.asked, ...this.askedAwhile };
    this.askedAwhile = {};
    await this.returnHome();
  }

  /** Back to the start view: popup closed, the start floor, the card's camera. */
  private async returnHome() {
    this.atHome = true;
    if (!this.house || !this.renderer) return;
    this.closePopup();
    // (a mode or a look that isn't remembered goes back too)
    const chosen = this.shownChoices(this.baseConfig);
    const remembered = this.config.remember ? chosen : {};
    if (Object.keys({ ...this.asked, ...(this.config.remember ? {} : chosen) }).length) {
      const { mode, level, floors } = { ...this.baseConfig, ...remembered };
      const plan = mode === "tilted" || (mode === "plan" && floors !== "all");
      return this.choose({ ...Object.fromEntries(SETTABLE.map((k) => [k, undefined])), ...remembered }, plan || level ? this.startLevel(this.house) : null);
    }
    const start = this.plan || this.config.level ? this.startLevel(this.house) : null;
    if (this._level !== start || this._section) await this.selectLevel(start);
    else await this.resetView();
    this.placeLabels();
  }

  private startOrbit() {
    // a slow turn, about 3° a second, drawn 20 times a second (labels hide while it turns)
    this._labels = [];
    this._lampButtons = [];
    this.orbitTimer = window.setInterval(() => {
      if (this.transitioning || this._event) return;
      this.renderer?.orbit(0.15, 0);
    }, 50);
  }

  private stopOrbit() {
    if (!this.orbitTimer) return;
    clearInterval(this.orbitTimer);
    this.orbitTimer = 0;
    // it moved the camera: the start view is not showing anymore
    this.atHome = false;
    this.placeLabels();
  }

  /** Turns to the first followed entity (or alarm) that just went active. */
  private followEvents(hass: Hass) {
    const house = this.house!;
    let hit: { entity: string; text: string } | null = null;
    for (const id of this.config.follow ?? []) {
      const now = hass.states[id]?.state;
      if (activation(id, this.followed.get(id), now) && !hit) hit = { entity: id, text: entityName(hass, hass.states[id]) ?? id };
      if (now !== undefined) this.followed.set(id, now);
    }
    if (this.config.follow_alarms)
      for (const r of this.alarmRooms) {
        const alerts = hardAlerts(this.roomSensors(r.room, r.levelId).alerts).join(",");
        const before = this.followed.get(`alarm:${r.key}`);
        if (before !== undefined && alerts && alerts !== before && !hit) hit = { entity: `alarm:${r.key}`, text: this.t(`card.alert_${alerts.split(",")[0]}` as StringKey) };
        this.followed.set(`alarm:${r.key}`, alerts);
      }
    if (!hit) return;
    const where = hit.entity.startsWith("alarm:") ? { levelId: hit.entity.slice(6).split("/")[0], roomId: hit.entity.slice(6).split("/")[1] } : whereIs(house, hass, hit.entity, this.openings);
    // someone is using the card, or a popup is open: leave it be
    if (!where || Date.now() - this.lastTouch < 20000 || this._popup) return;
    void this.showEvent(where, hit.text);
  }

  private unsubscribeShow?: () => Promise<void> | void;

  /** Flies to the area, floor or entity the homeslice.show action names, in the mode and look it names, for a while. */
  private async showAsked(m: ShowMessage) {
    if (!this.house || !this.hass) return;
    if (m.card && !m.card.includes(String(this.config.name))) return;
    if (m.home) return this.goHome();
    let where: { levelId: string; roomId?: string } | null = null;
    let text = "";
    if (m.area_id) {
      // (a room in several parts: the one on the floor shown, else its main one)
      const r = this.rooms.find((x) => x.room.areaId === m.area_id && x.levelId === this._level) ?? this.roomOf(m.area_id);
      if (r) where = { levelId: r.levelId, roomId: r.room.id };
      text = this.hass.areas?.[m.area_id]?.name ?? "";
    } else if (m.floor_id) {
      const level = this.floorsOf(this.house).find((l) => l.floorId === m.floor_id);
      if (level) where = { levelId: level.id };
      text = this.hass.floors?.[m.floor_id]?.name ?? level?.name ?? "";
    } else if (m.entity_id) {
      where = whereIs(this.house, this.hass, m.entity_id, this.openings);
      text = entityName(this.hass, this.hass.states[m.entity_id]) ?? m.entity_id;
    }
    if (m.message) text = m.message;
    const shown = shownOf({ mode: m.mode, look: m.look });
    if (this._walking && (where || Object.keys(shown).length)) await this.stopWalk();
    const popup = m.popup !== undefined && !!this.config.popups?.[m.popup];
    if (!where) {
      // a message, a popup, a mode or a look for the whole house: shown where the card is (a place it doesn't have: nothing)
      if (!m.message && (m.area_id || m.floor_id || m.entity_id || (!popup && !Object.keys(shown).length))) return;
      this._event = m.message ?? null;
      if (Object.keys(shown).length) {
        this.askedAwhile = shown;
        this.reshape();
      }
      clearTimeout(this.eventTimer);
      this.eventTimer = window.setTimeout(() => void this.endEvent(), (m.seconds ?? this.config.follow_seconds ?? 30) * 1000);
    } else {
      this.closePopup();
      await this.showEvent(where, text, m.seconds, shown, m.isolate);
    }
    if (popup) this.openCards(m.popup!);
    else if (m.panel && where?.roomId) this.openPopup(`${where.levelId}/${where.roomId}`);
    else return;
    this.eventPanel = this._popup?.key ?? null;
  }

  /** The panel or popup homeslice.show opened: closed again when it is over. */
  private eventPanel: string | null = null;

  private async showEvent(where: { levelId: string; roomId?: string }, text: string, seconds?: number, shown: Shown = {}, isolate = false) {
    const room = where.roomId ? this.rooms.find((r) => r.key === `${where.levelId}/${where.roomId}`) : undefined;
    this._event = room ? [...new Set([text, this.roomName(room)])].join(" · ") : text;
    // where to go back to (an event already shown keeps the first)
    if (this.eventReturn === undefined) this.eventReturn = this._level;
    if (Object.keys({ ...shown, ...this.askedAwhile }).length) {
      const { mode } = this.config;
      this.askedAwhile = shown;
      if (isolate && room) {
        this.reshape();
        // (in another mode the house is being built again: with only this room, then)
        if (mode === this.config.mode) await this.showOnly(room);
        else this.onlyNext(room);
      } else this.reshape(where.levelId, where.roomId);
    } else if (isolate && room) await this.showOnly(room);
    else if (this._only || this._level !== where.levelId || this.closeTo !== (where.roomId ?? null)) await this.selectLevel(where.levelId, where.roomId);
    clearTimeout(this.eventTimer);
    this.eventTimer = window.setTimeout(() => void this.endEvent(), (seconds ?? this.config.follow_seconds ?? 30) * 1000);
  }

  private async endEvent() {
    const back = this.eventReturn;
    this.eventReturn = undefined;
    this._event = null;
    // not if someone took over in the meantime
    if (this.eventPanel && this._popup?.key === this.eventPanel && Date.now() - this.lastTouch >= 20000) this.closePopup();
    this.eventPanel = null;
    const stay = back === undefined || Date.now() - this.lastTouch < 20000 || (this._level === back && !this.closeTo && !this._only);
    if (Object.keys(this.askedAwhile).length) {
      // (the mode and the look were for a while in any case)
      this.askedAwhile = {};
      return this.reshape(stay ? undefined : back);
    }
    if (stay) return;
    await this.selectLevel(back);
  }

  /** The colour steps per reading: the card's own, else the defaults. */
  private get steps() {
    return { ...HEATMAP_STEPS, ...this.config.thresholds };
  }

  /** The readings on a room's label. */
  private roomValues(r: PlacedRoom): AreaValue[] {
    if (!this.hass) return [];
    const kinds = this.ownRoom(r).values ?? this.config.values ?? ["temperature"];
    const values = this.valuesOf(r, kinds);
    const areas = this.areasOf(r.parts);
    const q = this.config.heatmap === "signal" && r.room.kind === "room" ? meanQuality(this.reception().filter((s) => s.areaId && areas.includes(s.areaId))) : null;
    return q === null ? values : [...values, { kind: "signal", text: `${Math.round(q)} %`, color: stepColor(q, this.steps.signal), icon: "mdi:signal" }];
  }

  /** How high a room's own floor is over its level's, there. */
  private floorAt(levelId: string, at: Vec2) {
    return this.renderer?.floorAt(levelId, at) ?? 0;
  }

  /** Where something `h` metres above the floor there is on screen. */
  private overFloor(levelId: string, at: Vec2, h: number) {
    return this.renderer!.project(levelId, at, this.floorAt(levelId, at) + h);
  }

  /** How high a lamp is above its level's floor: its piece's top, a strip's height, else near the ceiling. */
  private lampHeight(l: PlacedLight): number {
    const level = this.house?.levels.find((x) => x.id === l.levelId);
    // under a sloped roof: the ceiling where the lamp is
    const ceiling = this.renderer?.ceilingAt(l.levelId, l.at) ?? level?.height ?? 2.6;
    const floor = this.floorAt(l.levelId, l.at);
    if (l.height !== undefined) return floor + l.height;
    const piece = level?.rooms.find((r) => r.id === l.roomId)?.furniture.find((f) => f.entity === l.entity);
    if (piece) return piece.mount === "ceiling" ? Math.max(0.3, ceiling - piece.height) : floor + (piece.elevation ?? 0) + piece.height * 0.9;
    return ceiling * 0.9;
  }

  /** A room's lux reading for its label, when the card shows them. */
  private luxText(r: PlacedRoom): string | null {
    if (!this.config.lux || !this.hass || r.room.kind !== "room") return null;
    const v = roomReading(this.hass, r.room, "illuminance");
    return v === null ? null : `${formatNumber(this.hass.locale, Math.round(v), 0)} lx`;
  }

  /** The sensors of a room in all its parts. */
  private wholeSensors(r: PlacedRoom): AreaSensors {
    const all = r.parts.map((p) => this.roomSensors(p.room, p.levelId));
    return { presence: all.some((s) => s.presence), alerts: [...new Set(all.flatMap((s) => s.alerts))] };
  }

  /** The motion/presence and alarm sensors of a room (of one of its parts), as the card shows them. */
  private roomSensors(room: Room, levelId: string): AreaSensors {
    if (!this.hass) return { presence: false, alerts: [] };
    const s = room.areaId ? areaSensors(this.hass, room.areaId) : { presence: false, alerts: [] };
    // outside, "moisture" is rain, not a leak
    const alerts = room.kind === "outdoor" ? [] : [...s.alerts];
    // a window or door of the room open while it rains
    // (only tilted: a note of its own, tilted is not open)
    if (room.kind === "room" && this.raining) {
      const states = this.openings.filter((o) => o.levelId === levelId && o.room === room.id && (o.contact || o.tilt)).map((o) => windowState(this.hass!, o.contact, o.tilt).state);
      if (states.includes("open") || (room.roofWindows ?? []).some((w) => w.contact && contactOpen(this.hass!, w.contact))) alerts.push("rain");
      else if (states.includes("tilted")) alerts.push("rain_tilted");
    }
    // an alarm going off: the rooms where something moves
    if (room.kind === "room" && s.presence && alarmTriggered(this.hass)) alerts.unshift("alarm");
    // humid: air the room (when the air outside is drier), or a mould risk
    if (this.config.climate_hints && room.kind === "room") {
      const hint = climateHint(this.hass, room, this.outsideAir());
      if (hint) alerts.push(hint);
    }
    return { presence: this.config.presence !== false && s.presence, alerts };
  }

  /** It rains, says the rain sensor or the weather. */
  private get raining(): boolean {
    const hass = this.hass;
    if (!hass || this.config.rain === "none") return false;
    const id = this.config.rain ?? Object.keys(hass.states).find((e) => e.startsWith("weather."));
    const state = id ? hass.states[id]?.state : undefined;
    if (!id || !state) return false;
    return id.startsWith("weather.") ? RAINY.includes(state) : state === "on";
  }

  /** The power is out, says the card's outage sensor. */
  private get powerOut(): boolean {
    const id = this.config.power_outage;
    return !!id && this.hass?.states[id]?.state === "on";
  }

  // ----- floors -----

  private get plan() {
    // one floor at a time: the plan and the tilted plan (unless a plan shows all floors)
    return (this.config?.mode === "plan" && this.config.floors !== "all") || this.config?.mode === "tilted";
  }

  /** A plan's floors as the viewer chose them (its floor buttons), over the card's `floors`; null: as the card says. */
  private _planAll: boolean | null = null;

  /** A plan's floor buttons: one floor, or every floor side by side (the plan is built again). */
  private planFloors(levelId: string | null, room: string | null = null) {
    const all = levelId === null;
    if (all === (this.config.floors === "all")) {
      if (levelId) this.selectLevel(levelId, room);
      return;
    }
    this._planAll = all;
    this.startedOn = null;
    this.wholeHouse = all;
    if (this._section) {
      this._section = null;
      void this.renderer?.setSection(null, false);
    }
    this._level = levelId;
    this.closeTo = room;
    this._only = null;
    this.setConfig(this.baseConfig);
    this.hass = this.hass;
  }

  /** The floor shown first: the configured one, else the entrance floor (HA floor level 0), else the lowest. */
  private startLevel(house: House): string | null {
    const levels = this.floorsOf(house);
    if (this.config.level && levels.some((l) => l.id === this.config.level)) return this.config.level;
    const entrance = levels.find((l) => l.floorId && this.hass?.floors?.[l.floorId]?.level === 0);
    return (entrance ?? levels.find((l) => l.rooms.some((r) => r.kind === "outdoor")) ?? levels[0])?.id ?? null;
  }

  /** The side view looks from the next side (1: clockwise, −1: back). */
  private turnSide(step: 1 | -1) {
    if (!this._side) return;
    const order: Side[] = ["north", "east", "south", "west"];
    this._side = order[(order.indexOf(this._side) + step + 4) % 4];
    this._labels = [];
    this.updateComplete.then(() => {
      this.placeLabels();
      this.dispatchEvent(new CustomEvent("homeslice-rendered"));
    });
  }

  /** The side view's drawing, made again when the house or the look changes. */
  private sideDrawingFor(look: Side): SideDrawing | null {
    if (!this.house) return null;
    if (this.sideCache?.house !== this.house || this.sideCache.look !== look)
      this.sideCache = { house: this.house, look, drawing: sideDrawing(this.house, this.walls, sideLayout(this.house, look), stairTreads, !this.config.rooms?.length) };
    return this.sideCache.drawing;
  }

  /** Where a point of the side drawing (metres) is on the card: as the SVG's viewBox fits it. */
  private sideToScreen(drawing: SideDrawing, x: number, y: number): { x: number; y: number } {
    const canvas = this.renderRoot.querySelector("canvas");
    const w = canvas?.clientWidth ?? 0;
    const h = canvas?.clientHeight ?? 0;
    const b = drawing.bounds;
    const scale = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
    return { x: (w - (b.x1 - b.x0) * scale) / 2 + (x - b.x0) * scale, y: (h - (b.y1 - b.y0) * scale) / 2 + (b.y1 - y) * scale };
  }

  /** The side view, drawn: rooms, walls and slabs, windows and doors, stairs. */
  private renderSide(look: Side) {
    const dr = this.sideDrawingFor(look);
    if (!dr) return nothing;
    const b = dr.bounds;
    const rect = (r: { x0: number; x1: number; y0: number; y1: number }) => ({ x: r.x0, y: -r.y1, w: r.x1 - r.x0, h: r.y1 - r.y0 });
    return html`<svg class="side-view" viewBox="${b.x0} ${-b.y1} ${b.x1 - b.x0} ${b.y1 - b.y0}" preserveAspectRatio="xMidYMid meet" role="img" aria-label=${this.t("card.side_view_hint")}>
      ${dr.rooms.map((r) => {
        const q = rect(r);
        const part = this.rooms.find((x) => x.key === r.key);
        const on = !!this.hass && !!part && lightsLook(this.hass, this.partLights(part)) !== null;
        return svg`<rect class="room ${on ? "on" : ""}" data-room=${r.key} x=${q.x} y=${q.y} width=${q.w} height=${q.h} @click=${() => this.roomAct(r.key, "tap")} @contextmenu=${this.rightClick(() => this.roomAct(r.key, "hold"))}></rect>`;
      })}
      ${dr.steps.map((s) => {
        const q = rect(s);
        return svg`<rect class="step" x=${q.x} y=${q.y} width=${q.w} height=${q.h}></rect>`;
      })}
      ${dr.roofs.map((pts) => svg`<polygon class="roof" points=${pts.map(([x, y]) => `${x},${-y}`).join(" ")}></polygon>`)}
      ${dr.bars.map((w) => {
        const q = rect(w);
        return svg`<rect class="bar" x=${q.x} y=${q.y} width=${q.w} height=${q.h}></rect>`;
      })}
      ${dr.openings.map((o) => {
        const q = rect(o);
        return svg`<rect class=${o.kind} x=${q.x} y=${q.y} width=${q.w} height=${q.h}></rect>`;
      })}
      ${dr.railings.map((w) => {
        const q = rect(w);
        return svg`<rect class="railing" x=${q.x} y=${q.y} width=${q.w} height=${q.h}></rect>`;
      })}
      <line class="ground" x1=${b.x0} x2=${b.x1} y1="0.3" y2="0.3"></line>
    </svg>`;
  }

  /** Shows a section: all floors, cut along its line, seen across it. Again: the whole house. */
  private async selectSection(id: string) {
    if (!this.renderer || !this.house) return;
    if (this._only) await this.draw(null);
    const section = this._section === id ? null : (this.house.sections.find((s) => s.id === id) ?? null);
    // a plan goes back to the floor it showed
    if (section && !this._section) this.sectionFrom = this._level;
    this._section = section?.id ?? null;
    this.closeTo = null;
    this.clearLabels();
    this.transitioning = true;
    if (section) {
      this._level = null;
      await this.renderer.setFocus(null);
      await this.renderer.setSection(section);
    } else {
      await this.renderer.setSection(null);
      const back = this.plan ? this.house.levels.find((l) => l.id === this.sectionFrom) ?? this.house.levels.find((l) => l.id === this.startLevel(this.house!)) : undefined;
      this._level = back?.id ?? null;
      await this.renderer.setFocus(back ? back.index : null);
    }
    this.transitioning = false;
    this.placeLabels();
    this.dispatchEvent(new CustomEvent("homeslice-rendered"));
  }

  // ----- one room without the rest of the house -----

  /** The floor to be on for a room alone: its own, or the whole house for one with parts on several. */
  private onlyLevel(r: PlacedRoom) {
    return !this.plan && (this.config.floors === "all" || r.parts.some((p) => p.levelId !== r.levelId)) ? null : r.levelId;
  }

  /** Flies to a room, then the rest of the house fades away: until another floor is chosen, a double tap, or the time is up. */
  private async showOnly(r: PlacedRoom) {
    const [main] = r.parts;
    if (this._side || this._only === main.key) return;
    const from = this.fromHere;
    const level = this.onlyLevel(main);
    if (level === null && this._level === null) await this.flyBack();
    else if (this._only || this._level !== level || this.closeTo !== main.room.id) await this.selectLevel(level, level && main.room.id);
    this.transitioning = true;
    await this.draw(main.key);
    this.transitioning = false;
    this.cameFrom = from;
    this.placeLabels();
  }

  /** Only this room, or (when it is shown on its own already) the house again. */
  private async toggleOnly(r: PlacedRoom) {
    this.closePopup();
    if (this._walking) await this.stopWalk();
    return r.parts[0].key === this._only ? this.leaveOnly() : this.showOnly(r);
  }

  /** The floor to go back to from a room: the one shown before the first of them. */
  private get fromHere() {
    return this.eventReturn !== undefined ? this.eventReturn : this._only || this.closeTo ? this.cameFrom : this._level;
  }

  /** The camera close to a room, the house round it stays; there already: back. */
  private toggleClose(r: PlacedRoom) {
    this.closePopup();
    if (this._only || this._level !== r.levelId || this.closeTo !== r.room.id) {
      this.cameFrom = this.fromHere;
      return this.goToFloor(r.levelId, r.room.id);
    }
    if (this.cameFrom === this._level) void this.flyBack();
    else this.goToFloor(this.cameFrom);
  }

  private roomHeld = 0;

  /** A tap on a room (its name, its floor, its button), or a long press or right click there. */
  private roomAct(key: string, kind: "tap" | "hold") {
    const { room_tap, room_hold, room_panel } = this.config;
    // (`room_panel: false`: rooms do nothing, unless they are told to)
    const usual = room_panel === false ? "none" : kind === "tap" ? "panel" : "isolate";
    let does = (kind === "tap" ? room_tap : room_hold) ?? usual;
    if (kind === "hold") {
      // (a phone's long press sends a right click, too)
      if (Date.now() - this.roomHeld < 700) return;
      this.roomHeld = Date.now();
    }
    // the side view shows every room, and one room is on its own as it is
    if ((does === "isolate" || does === "highlight") && (this._side || this.wholeRooms().length < 2)) does = kind === "tap" ? "panel" : "none";
    if (does === "panel") return this.openPopup(key);
    const room = this.rooms.find((r) => r.key === key);
    if (!room || this.transitioning) return;
    if (does === "isolate") void this.toggleOnly(room);
    else if (does === "highlight") this.toggleClose(room);
  }

  private get onlyName() {
    const room = this.rooms.find((r) => r.key === this._only);
    return room ? this.roomName(room) : "";
  }

  /** The house about to be built again is only this room. */
  private onlyNext(r: PlacedRoom) {
    const [main] = r.parts;
    if (this._side) return;
    this._level = this.onlyLevel(main);
    this.wholeHouse = this._level === null;
    this.closeTo = this._level && main.room.id;
    this._only = main.key;
    this.cameFrom = this.eventReturn ?? null;
  }

  /** Back to the whole house, where it was before; an event's time is over with it. */
  private async leaveOnly() {
    clearTimeout(this.eventTimer);
    if (this.eventReturn !== undefined) {
      this.lastTouch = 0;
      await this.endEvent();
    } else if (this.plan || this.cameFrom === this._level) await this.flyBack();
    else await this.selectLevel(this.cameFrom);
    this.lastTouch = Date.now();
    this.placeLabels();
  }

  /** Draws only a room, or (null) all of the house again, from where the camera is: what is round the room fades away, or in. */
  private async draw(only: string | null) {
    const canvas = this.renderRoot.querySelector("canvas");
    if (!this.house || !this.renderer || !canvas) return;
    this.clearLabels();
    // a still of what is shown stays while the house is built again: over it and then fading away,
    // or (all of the house) under it while that fades in; the room is there all the time
    const still = Object.assign(document.createElement("canvas"), { className: "still", width: canvas.width, height: canvas.height });
    still.style.zIndex = only ? "0" : "-1";
    // (a WebGL picture can be copied only right after it was drawn)
    this.renderer.draw();
    still.getContext("2d")!.drawImage(canvas, 0, 0);
    canvas.after(still);
    if (!only) canvas.style.opacity = "0";
    this._only = only;
    await this.show(this.house, this.walls);
    // (which placed the names again: they come back once the camera is there)
    this.clearLabels();
    // (its furniture as it is, not the simple shapes before it: a moment, once it was loaded)
    await Promise.race([this.renderer.modelsReady(), new Promise((done) => setTimeout(done, 600))]);
    this.renderer.draw();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) await (only ? still.animate({ opacity: [1, 0] }, 300) : canvas.animate({ opacity: [0, 1] }, 300)).finished;
    canvas.style.opacity = "";
    still.remove();
  }

  /** The camera back where it starts: all of the floor (or house) shown. */
  private async resetView() {
    if (this._only) await this.draw(null);
    this.closeTo = null;
    await this.renderer?.resetView();
  }

  /** Turns to a floor (the one shown: back to the whole house), close to one of its rooms; from there its floor is all of it again. */
  private async selectLevel(id: string | null, room: string | null = null) {
    if (!this.renderer || !this.house) return;
    const same = id === this._level && room === this.closeTo && !this._only;
    // a plan shows one floor all the time
    if (this.plan && (id === null || same)) return;
    // busy from the start: whoever waits for the floor change waits through the hover's end too
    this.transitioning = true;
    this.clearLabels();
    if (this._only) await this.draw(null);
    // a floor (or the whole house) ends a section
    if (this._section) {
      this._section = null;
      await this.renderer.setSection(null);
    }
    this._level = same ? null : id;
    this.closeTo = this._level && room;
    this.wholeHouse = this._level === null;
    this.startedOn = null;
    const index = this._level ? this.house.levels.find((l) => l.id === this._level)?.index ?? null : null;
    this._hover = null;
    await this.renderer.setHover(null);
    await this.renderer.setFocus(index, true, this.closeTo);
    this.transitioning = false;
    this.placeLabels();
    this.dispatchEvent(new CustomEvent("homeslice-rendered"));
  }

  private levelName(levelId: string) {
    const level = this.house?.levels.find((l) => l.id === levelId);
    if (!level) return levelId;
    return (level.floorId && this.hass?.floors?.[level.floorId]?.name) || level.name;
  }

  // ----- rooms made of several parts: one room to look at and to tap -----

  /** The rooms (of a floor), each as its parts there, the main one first. */
  private wholeRooms(levelId: string | null = null): PlacedRoom[][] {
    return [...new Set(this.rooms.filter((r) => !levelId || r.levelId === levelId).map((r) => r.parts))].map((parts) => parts.filter((r) => !levelId || r.levelId === levelId));
  }

  private areasOf(parts: PlacedRoom[]): string[] {
    return [...new Set(parts.flatMap((r) => r.room.areaId ?? []))];
  }

  /** The room of an area: its main part. */
  private roomOf(areaId: string) {
    const all = this.rooms.filter((r) => r.room.areaId === areaId);
    return all.find((r) => r === r.parts[0]) ?? all[0];
  }

  /** Whose sensors to ask for alarms: a part in its main room's area has none of its own. */
  private get alarmRooms() {
    return this.rooms.filter((r) => r === r.parts[0] || !r.room.sharesArea);
  }

  /** What the card's `rooms:` says about a room: for a part, over that for the whole of it. */
  private ownRoom(r: PlacedRoom): CardRoom {
    const [main] = r.parts;
    return { ...cardRoom(this.ownRooms, main.levelId, main.room.id), ...cardRoom(this.ownRooms, r.levelId, r.room.id) };
  }

  /** A room's readings: each its own, else that of the first of its other parts that has it. */
  private valuesOf(r: PlacedRoom, kinds: string[]): AreaValue[] {
    return kinds.flatMap((kind) => [r, ...r.parts].map((p) => roomValues(this.hass!, p.room, [kind], this.steps)).find((v) => v.length) ?? []);
  }

  /** The placed lamps of these rooms (their areas' and any added in the editor). */
  private partLights(...parts: PlacedRoom[]): string[] {
    const keys = new Set(parts.map((r) => r.key));
    return [...new Set(this.lamps.filter((l) => keys.has(`${l.levelId}/${l.roomId}`)).map((l) => l.entity))];
  }

  /** A room's lights, in all its parts. */
  private roomLights(key: string): string[] {
    return this.partLights(...(this.rooms.find((r) => r.key === key)?.parts ?? []));
  }

  private toggleLights(label: Label) {
    const entity_id = this.roomLights(label.key);
    if (!entity_id.length || !this.hass) return;
    this.note(this.t(label.on ? "card.note_lights_off" : "card.note_lights_on", { name: label.name }));
    void this.hass.callService("light", label.on ? "turn_off" : "turn_on", {}, { entity_id });
  }

  // ----- lamp gestures: tap toggles, drag up or down dims, a long press opens the details -----

  /** Where the brightest of them is now, in per cent (0 when off). */
  private brightnessOf(entities: string[]) {
    return Math.max(0, ...entities.map((id) => (this.hass?.states[id]?.state === "on" ? Math.round((((this.hass.states[id].attributes.brightness as number | undefined) ?? 255) / 255) * 100) : 0)));
  }

  /** `across`: the button is a slider, dragged sideways (up and down scrolls the page there). */
  private lampDown(e: PointerEvent, entities: string[], long: () => void, across = false) {
    if (!entities.length || !this.hass) return;
    e.stopPropagation();
    const button = e.currentTarget as HTMLElement;
    button.setPointerCapture(e.pointerId);
    const start = this.brightnessOf(entities);
    const rect = button.getBoundingClientRect();
    const wrap = this.renderRoot.querySelector<HTMLElement>(".wrap")!.getBoundingClientRect();
    this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, ...(across ? { across: rect.width } : {}), start, pct: start, entities, dimming: false, done: false, at: { x: rect.left + rect.width / 2 - wrap.left, y: Math.min(rect.top - wrap.top, wrap.height - 48) } };
    clearTimeout(this.holdTimer);
    this.holdTimer = window.setTimeout(() => {
      if (!this.gesture || this.gesture.dimming) return;
      this.gesture.done = true;
      long();
    }, 550);
  }

  private lampMove = (e: PointerEvent) => {
    const g = this.gesture;
    if (!g || g.id !== e.pointerId || g.done) return;
    const by = g.across ? e.clientX - g.x : g.y - e.clientY;
    if (!g.dimming && Math.abs(by) < 8) return;
    // a drag: no long press any more; 1 % per 1.5 px, up is brighter (a slider: as far as the finger goes on it)
    g.dimming = true;
    clearTimeout(this.holdTimer);
    g.pct = Math.max(0, Math.min(100, Math.round(g.start + (g.across ? (by / g.across) * 100 : by / 1.5))));
    this._dim = { x: g.at.x, y: g.at.y, pct: g.pct };
  };

  private lampUp = (e: PointerEvent) => {
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) return;
    clearTimeout(this.holdTimer);
    if (g.dimming) {
      g.done = true;
      this._dim = null;
      const name = g.entities.length === 1 ? this.entityName(g.entities[0]) : (this._labels.find((l) => this.roomLights(l.key).join() === g.entities.join())?.name ?? this.t("card.note_lights"));
      this.note(g.pct > 0 ? this.t("card.note_dimmed", { name, pct: g.pct }) : this.t("card.note_off", { name }));
      void this.hass?.callService("light", g.pct > 0 ? "turn_on" : "turn_off", g.pct > 0 ? { brightness_pct: g.pct } : {}, { entity_id: g.entities });
    }
    // the click that follows belongs to the gesture when it dimmed or held
    this.swallowClick = g.done;
    this.gesture = null;
  };

  private lampClick(tap: () => void) {
    if (this.swallowClick) {
      this.swallowClick = false;
      return;
    }
    tap();
  }

  private toggleLamp(lamp: LampButton) {
    this.note(this.t(lamp.on ? "card.note_off" : "card.note_on", { name: lamp.name }));
    void this.hass?.callService("light", lamp.on ? "turn_off" : "turn_on", {}, { entity_id: lamp.entities });
  }

  /** Places the lamps; only redone when the house's lights or their areas change. */
  private syncLamps(hass: Hass) {
    if (!this.house) return;
    const listed = this.listed;
    const lamps = this.house.levels.flatMap((level) => {
      const lit = areaLightRooms(level.rooms);
      return level.rooms
        .filter((room) => room.kind !== "void")
        .flatMap((room) => {
          const floor = room.kind === "room" ? innerPolygon(room.polygon, this.walls.get(level.id) ?? []) : room.polygon;
          // indirect light washes the walls of the room's floor
          return placeLights(level.id, room, floor, room.areaId && lit.has(room.id) ? areaEntities(hass, room.areaId, "light") : [], listed).map((l) => (l.type === "indirect" ? { ...l, outline: floor } : l));
        });
    });
    const signature = JSON.stringify(lamps);
    if (signature === this.lampSignature) return;
    this.lampSignature = signature;
    this.lamps = lamps;
    this.renderer?.setLamps(lamps);
    this.stateSignature = ""; // lamps were rebuilt: apply their states again
  }

  // ----- popup -----

  private roomName({ parts: [{ room }] }: PlacedRoom) {
    return (room.areaId && this.hass?.areas?.[room.areaId]?.name) || room.name || room.id;
  }

  /** A popup of one's own with Home Assistant's cards: one of `popups:` by its name, or what it shows. */
  private openCards(popup: string | PopupOverride, name = "") {
    const named = typeof popup === "string";
    const p = named ? this.config.popups?.[popup] : popup;
    // (a room's entry there: its panel)
    const room = named && p ? this.rooms.find((r) => r.room.id === popup || r.room.areaId === popup) : undefined;
    if (room) return this.openPopup(room.key);
    if (!p?.cards?.length) return;
    const title = p.name ?? (name || (named ? popup : ""));
    this._popup = { key: `own:${named ? popup : title}`, name: title, layout: p, sections: [{ title: "", cards: p.cards }] };
  }

  /** The popup its editor is working on (an entry of `popups:`). */
  private previewed: string | null = null;
  /** …and what it shows of it. */
  private previewOf = "";
  /** Its cards are placed by hand here: whom to tell, the one worked on, and what ends it. */
  private placing: Placing | null = null;
  private picked = -1;
  private stopPlacing: (() => void) | null = null;

  /** For the card's editor: shows this popup on the card beside it, null: the house again. `placing`: its cards can be moved there. */
  previewPopup(id: string | null, placing: Placing | null = null, picked = -1) {
    this.placing = placing;
    this.picked = picked;
    this.markPicked();
    // (told again after each change: only what is new)
    const of = id === null ? "" : JSON.stringify([id, this.baseConfig.popups?.[id]]);
    if (this.previewed === id && this.previewOf === of) return;
    if (!this.house) return;
    this.previewed = id;
    this.previewOf = of;
    this.closePopup();
    if (id !== null) this.openCards(id);
  }

  /** The popup's cards that are its own (a room's come before them): the last of the popup. */
  private get ownCards() {
    const cards = this.previewed !== null ? this.baseConfig.popups?.[this.previewed]?.cards : undefined;
    const grid = [...this.renderRoot.querySelectorAll<HTMLElement>(".popup .cards")].at(-1);
    return cards?.length && grid ? { cards, grid } : null;
  }

  private markPicked() {
    const own = this.ownCards;
    if (own) [...own.grid.children].forEach((x, i) => x.classList.toggle("picked", i === this.picked));
  }

  private openPopup(key: string) {
    if (this.config.room_panel === false) return;
    const parts = this.rooms.find((x) => x.key === key)?.parts;
    if (!parts || !this.hass) return;
    const areas = this.areasOf(parts);
    const override = [...parts.map((r) => r.room.id), ...areas].map((id) => this.config.popups?.[id]).find((p) => p);
    // the room's own blinds, contacts and awning, even when HA has them in no area
    const placed = parts
      .flatMap((r) => [
        ...r.room.cameras.map((c) => c.entity),
        ...r.room.devices.map((d) => d.entity),
        ...this.openings.filter((o) => o.levelId === r.levelId && o.room === r.room.id).flatMap((o) => [o.cover, o.contact]),
        ...(r.room.roofWindows ?? []).flatMap((w) => [w.cover, w.contact]),
        ...this.partLights(r),
        r.room.awning,
        // what its furniture is linked to (a TV, a washing machine, …)
        ...r.room.furniture.map((f) => f.entity),
      ])
      .filter((e): e is string => !!e);
    const generated: { title: string; cards: Record<string, unknown>[] }[] =
      override?.mode === "replace"
        ? []
        : areaPopup(this.hass, areas, placed).map((s: PopupSection) => ({ title: this.t(`popup.${s.title}` as StringKey), cards: s.cards }));
    const sections = override?.cards?.length ? [...generated, { title: generated.length ? this.t("popup.more") : "", cards: override.cards }] : generated;
    // the house book: the room's own entry, and its pieces and doors/windows that have one
    const [own, ...others] = parts.flatMap((r) => this.seenInfo(r.room.info) ?? []);
    const items: Described[] = parts.flatMap((r) => [
      ...r.room.furniture.flatMap((f) => {
        const info = this.seenInfo(f.info);
        return info ? [{ name: this.infoName(info, f.type), info, ...(f.entity ? { entity: f.entity } : {}) }] : [];
      }),
      // (every door and window of the room: the card's own list has only the linked ones)
      ...(this.house?.levels.find((l) => l.id === r.levelId)?.openings ?? [])
        .filter((o) => o.room === r.room.id)
        .flatMap((o) => {
          const info = this.seenInfo(o.info);
          const entity = o.cover ?? o.lock ?? o.contact;
          return info ? [{ name: this.infoName(info, o.type), info, ...(entity ? { entity } : {}) }] : [];
        }),
    ]);
    const name = this.roomName(parts[0]);
    items.unshift(...others.map((info) => ({ name: info.name ?? name, info })));
    this._popup = { key: parts[0].key, name, areas, sections, layout: override, ...(own || items.length ? { about: { ...(own ? { info: own } : {}), items } } : {}) };
  }

  // ----- the menu: every light and every blind in one list -----

  /** A room's blinds and other covers: on its doors and windows, in its roof, over its terrace, else in its area. */
  private roomCovers(...parts: PlacedRoom[]): string[] {
    const placed = parts.flatMap((r) => [
      ...this.openings.filter((o) => o.levelId === r.levelId && o.room === r.room.id).flatMap((o) => [o.cover, o.blind, o.contact]),
      ...(r.room.roofWindows ?? []).flatMap((w) => [w.cover, w.contact]),
      r.room.awning,
    ]).filter((e): e is string => !!e?.startsWith("cover.") && !!this.hass?.states[e]);
    return [...new Set([...placed, ...(this.hass ? areaEntities(this.hass, this.areasOf(parts), "cover") : [])])];
  }

  /** What the menu lists, by room, the top floor first (an entity once, in the first room that has it). */
  private menuRooms({ kind, level }: NonNullable<Popup["menu"]>) {
    const seen = new Set<string>();
    return this.wholeRooms(level)
      .sort(([a], [b]) => b.levelIndex - a.levelIndex)
      .flatMap((parts) => {
        const [r] = parts;
        const entities = (kind === "light" ? this.partLights(...parts) : this.roomCovers(...parts)).filter((e) => this.hass?.states[e] && !seen.has(e) && seen.add(e));
        return entities.length ? [{ room: r, entities }] : [];
      });
  }

  /** Opens the menu: lights first, of the floor shown; the other kind when there are none of these. */
  private openMenu(kind: MenuKind = "light", level = this._level) {
    if (!this.hass) return;
    const both = this.menuRooms({ kind, level });
    const other: MenuKind = kind === "light" ? "cover" : "light";
    const menu = !both.length && this.menuRooms({ kind: other, level }).length ? { kind: other, level } : { kind, level };
    const floors = !level && this.floorsOf(this.house).length > 1;
    this._popup = {
      key: "menu",
      name: this.t("card.menu"),
      menu,
      sections: this.menuRooms(menu).map(({ room, entities }) => ({
        title: floors ? `${this.roomName(room)} · ${this.levelName(room.levelId)}` : this.roomName(room),
        cards: entities.map((entity) => ({ type: "tile", entity, features: menu.kind === "light" ? [{ type: "light-brightness" }] : coverFeatures(this.hass!, entity) })),
      })),
    };
  }

  /** A blind (awnings and garage doors that don't say what they are, but hang where one does: never moved with the blinds). */
  private movesWithBlinds = (e: string) =>
    isBlind(this.hass!, e) && !(this.house?.levels ?? []).some((l) => l.rooms.some((r) => r.awning === e) || l.openings.some((o) => o.type === "garage_door" && o.cover === e));

  /** Opens or closes these blinds, with a way back. */
  private moveAll(blinds: string[], open: boolean) {
    this.runAll(moveBlinds(this.hass!, blinds, open, this.house?.invertedCovers ?? []), open ? "card.menu_opened" : "card.menu_closed", open ? "card.menu_none_closed" : "card.summary_none_open");
  }

  /** The menu's head: lights or blinds with how many are on or open, whose floor, and all at once. */
  private renderMenu(menu: NonNullable<Popup["menu"]>) {
    const hass = this.hass!;
    const inverted = this.house?.invertedCovers ?? [];
    const of = (kind: MenuKind) => this.menuRooms({ kind, level: menu.level }).flatMap((x) => x.entities);
    const entities = of(menu.kind);
    const moves = this.movesWithBlinds;
    const tab = (kind: MenuKind, icon: string) => {
      const list = of(kind);
      const on = list.filter((e) => (kind === "light" ? hass.states[e].state === "on" : (coverOpen(hass, e, inverted.includes(e)) ?? 0) > 0));
      // (what "close all" leaves alone, an awning or the garage, is counted on its own)
      const n = kind === "light" ? on.length : on.filter(moves).length;
      const count = [
        n ? this.t(kind === "light" ? "card.summary_count_on" : "card.summary_count_open", { count: n }) : this.t(kind === "light" ? "card.summary_none_on" : "card.summary_none_open"),
        ...(on.length > n ? [this.t("card.menu_others_open", { count: on.length - n })] : []),
      ].join(" · ");
      return list.length
        ? html`<button data-menu=${kind} aria-pressed=${kind === menu.kind} @click=${() => this.openMenu(kind, menu.level)}><ha-icon icon=${icon}></ha-icon><span>${this.t(`card.summary_type_${kind}`)}<small>${count}</small></span></button>`
        : nothing;
    };
    const blinds = entities.filter(moves);
    const move = (open: boolean) => this.moveAll(blinds, open);
    const floors = this.floorsOf(this.house).filter((l) => l.kind !== "roof");
    return html`<div class="menu">
      <div class="tabs">${tab("light", "mdi:lightbulb-group")}${tab("cover", "mdi:window-shutter")}</div>
      <div class="menu-row">
        ${floors.length > 1
          ? html`<select aria-label=${this.t("card.menu_floor")} @change=${(e: Event) => this.openMenu(menu.kind, (e.target as HTMLSelectElement).value || null)}>
              <option value="" ?selected=${!menu.level}>${this.t("card.all_floors")}</option>
              ${[...floors].reverse().map((l) => html`<option value=${l.id} ?selected=${l.id === menu.level}>${this.levelName(l.id)}</option>`)}
            </select>`
          : nothing}
        ${menu.kind === "light" && entities.length
          ? html`<button data-all="off" @click=${() => this.runAll(allOff(hass, entities), "card.all_off_note", "card.all_off_none")}><ha-icon icon="mdi:lightbulb-off-outline"></ha-icon>${this.t("card.menu_all_off")}</button>`
          : blinds.length
            ? html`<button data-all="open" @click=${() => move(true)}><ha-icon icon="mdi:arrow-up"></ha-icon>${this.t("card.menu_open_all")}</button>
                <button data-all="close" @click=${() => move(false)}><ha-icon icon="mdi:arrow-down"></ha-icon>${this.t("card.menu_close_all")}</button>`
            : nothing}
        <span class="done" role="status"
          >${this._note ?? this._undo?.text ?? ""}${this._undo ? html`<button @click=${() => this.undoNow()}>${this.t("card.undo")}</button>` : nothing}</span
        >
      </div>
    </div>`;
  }

  // ----- what needs doing: HA's to-do items and calendar events, on the plan -----

  /** Follows the card's to-do lists (HA's own subscription, as its to-do card) and fetches its calendars' coming events. */
  private syncLists() {
    const hass = this.hass;
    if (!hass?.connection) return;
    const want = new Set(this.config.todo ?? []);
    for (const [id, unsub] of this.todoSubs)
      if (!want.has(id)) {
        unsub();
        this.todoSubs.delete(id);
        this.todoItems.delete(id);
      }
    for (const id of want) {
      if (this.todoSubs.has(id)) continue;
      // (taken before the subscription answers, so a quick second update doesn't subscribe twice)
      this.todoSubs.set(id, () => undefined);
      void hass.connection
        .subscribeMessage<{ items: { uid: string; summary: string; status: string; due?: string | null; description?: string | null }[] }>(
          (m) => {
            this.todoItems.set(id, m.items.filter((i) => i.status === "needs_action").map((i) => ({ source: "todo", list: id, uid: i.uid, summary: i.summary, ...(i.description ? { description: i.description } : {}), ...(i.due ? { due: i.due } : {}) })));
            this.updateAttention();
          },
          { type: "todo/item/subscribe", entity_id: id },
        )
        .then((unsub) => (this.todoSubs.has(id) ? this.todoSubs.set(id, () => void unsub()) : void unsub()))
        .catch(() => this.todoSubs.delete(id));
    }
    const calendars = this.config.calendar ?? [];
    for (const id of [...this.calendarItems.keys()]) if (!calendars.includes(id)) this.calendarItems.delete(id);
    // again when a calendar's state changes (its next event), and every 15 minutes
    const stale = Date.now() - this.calendarFetched > 900_000;
    if (stale) this.calendarFetched = Date.now();
    for (const id of calendars) {
      const seen = hass.states[id]?.last_changed ?? "";
      if (stale || this.calendarSeen.get(id) !== seen) {
        this.calendarSeen.set(id, seen);
        void this.fetchCalendar(id);
      }
    }
  }

  private async fetchCalendar(id: string) {
    if (!this.hass?.callApi) return;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + ((this.config.calendar_days ?? 7) + 1) * 86_400_000);
    try {
      const events = await this.hass.callApi<{ summary: string; uid?: string; description?: string; start: { date?: string; dateTime?: string }; end: { date?: string; dateTime?: string } }[]>(
        "GET",
        `calendars/${id}?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`,
      );
      this.calendarItems.set(id, events.map((e) => ({ source: "calendar", list: id, summary: e.summary, ...(e.uid ? { uid: e.uid } : {}), ...(e.description ? { description: e.description } : {}), start: e.start.dateTime ?? e.start.date, end: e.end.dateTime ?? e.end.date })));
      this.updateAttention();
    } catch {
      // a calendar that isn't there (any more)
    }
  }

  /** The places an item can belong to: rooms, pieces and doors/windows with an entity or a house-book name. */
  private makePlaces(): Place[] {
    const out: Place[] = [];
    for (const level of this.house?.levels ?? []) {
      for (const room of level.rooms) {
        if (room.kind === "void") continue;
        const key = `${level.id}/${room.id}`;
        const placed = this.rooms.find((r) => r.key === key);
        const name = placed ? this.roomName(placed) : (room.name ?? room.id);
        const info = this.seenInfo(room.info);
        out.push({ key, kind: "room", levelId: level.id, roomId: room.id, names: placed && placed !== placed.parts[0] ? [] : [name], entities: [], title: name, ...(info ? { info } : {}) });
        room.furniture.forEach((f, i) => {
          const book = this.seenInfo(f.info);
          const entities = [f.entity, ...(f.readings ?? [])].filter((e): e is string => !!e);
          if (!entities.length && !book?.name) return;
          out.push({ key: `${key}/p${i}`, kind: "piece", levelId: level.id, roomId: room.id, names: book?.name ? [book.name] : [], entities, title: book ? this.infoName(book, f.type) : f.entity ? this.entityName(f.entity) : this.t(`furniture.${f.type}` as StringKey), ...(book ? { info: book } : {}) });
        });
      }
      for (const o of level.openings) {
        const book = this.seenInfo(o.info);
        const entities = [o.cover, o.lock, o.contact, o.blind].filter((e): e is string => !!e);
        if (!entities.length && !book?.name) continue;
        out.push({ key: `${level.id}/${o.room}/o:${o.id}`, kind: "opening", levelId: level.id, roomId: o.room, names: book?.name ? [book.name] : [], entities, title: book ? this.infoName(book, o.type) : this.t(`editor.opening_${o.type}` as StringKey), ...(book ? { info: book } : {}) });
      }
    }
    return out;
  }

  /** Puts every item where it belongs (items naming no place stay off the plan). */
  private updateAttention() {
    const items = [...this.todoItems.values(), ...this.calendarItems.values()].flat();
    const out = new Map<string, Item[]>();
    if (this.house && items.length) {
      this.places = this.makePlaces();
      for (const item of items) {
        const place = placeOf(item, this.places);
        if (place) out.set(place.key, [...(out.get(place.key) ?? []), item]);
      }
    }
    this._attention = out;
    if (this.renderer) this.placeLabels();
  }

  /** Today in the viewer's time, "YYYY-MM-DD". */
  private today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  /** A note where something needs doing: over a piece, a door or a room's name; a tap shows what. */
  private attentionBadges() {
    if (!this._attention.size || !this.house || !this.renderer) return [];
    const today = this.today();
    return [...this._attention].flatMap(([key, items]) => {
      const place = this.places.find((p) => p.key === key);
      if (!place || (this._level && place.levelId !== this._level) || !this.renderer!.isLevelVisible(place.levelId)) return [];
      const room = this.house!.levels.find((l) => l.id === place.levelId)?.rooms.find((r) => r.id === place.roomId);
      let p: { x: number; y: number } | null = null;
      if (place.kind === "piece") {
        const f = room?.furniture[Number(/\/p(\d+)$/.exec(key)?.[1])];
        p = f ? this.overFloor(place.levelId, f.at, (f.elevation ?? 0) + f.height + 0.1) : null;
        // above the piece's own note, if it has one
        if (p && (f?.entity || f?.readings?.length)) p = { ...p, y: p.y - 30 };
      } else if (place.kind === "opening") {
        const o = this.openings.find((x) => `${x.levelId}/${x.room}/o:${x.id}` === key);
        p = o ? this.renderer!.project(o.levelId, o.at, o.top + 0.15) : null;
      } else {
        const r = this.rooms.find((x) => x.key === key);
        p = r ? this.overFloor(r.levelId, r.point, 0.05) : null;
        // above the room's name
        if (p) p = { ...p, y: p.y - 44 };
      }
      if (!p) return [];
      const first = items[0];
      const pressing = items.some((i) => i.source === "todo" && ["overdue", "today"].includes(urgency(i, today)));
      return [{ entity: "", ...p, icon: first.source === "todo" ? "mdi:clipboard-check-outline" : "mdi:calendar-star", text: items.length > 1 ? `${first.summary} +${items.length - 1}` : first.summary, urgent: pressing, open: () => this.openAttention(key) }];
    });
  }

  /** What needs doing at a place: its house-book entry (with it on top), the room's panel, or a panel of its own. */
  private openAttention(key: string) {
    const place = this.places.find((p) => p.key === key);
    if (!place) return;
    const roomKey = `${place.levelId}/${place.roomId}`;
    if (place.kind === "room") return this.openPopup(roomKey);
    if (place.info) {
      const room = this.house?.levels.find((l) => l.id === place.levelId)?.rooms.find((r) => r.id === place.roomId);
      const kind = place.kind === "piece" ? room?.furniture[Number(/\/p(\d+)$/.exec(key)?.[1])]?.type : this.house?.levels.find((l) => l.id === place.levelId)?.openings.find((o) => key.endsWith(`/o:${o.id}`))?.type;
      return this.openInfo(place.info, kind, place.entities[0], roomKey);
    }
    this._popup = { key: `todo:${key}`, name: place.title ?? key, todo: key, sections: [] };
  }

  /** The items at a house-book entry's place. */
  private itemsAt(info: InfoInput): Item[] {
    const place = this.places.find((p) => p.info === info && p.kind !== "room");
    return place ? (this._attention.get(place.key) ?? []) : [];
  }

  /** Everything to do in a room: at the room, its pieces and its doors/windows. */
  private itemsInRoom(roomKey: string): Item[] {
    return [...this._attention].filter(([key]) => key === roomKey || key.startsWith(`${roomKey}/`)).flatMap(([, items]) => items);
  }

  /** When an item is: overdue since, today, due on, or a calendar event's day and time. */
  private itemWhen(item: Item, today: string) {
    const when = item.source === "todo" ? item.due : item.start;
    if (!when) return "";
    const timed = when.length > 10;
    const date = new Intl.DateTimeFormat(this.hass?.locale?.language, { weekday: "short", day: "numeric", month: "short", ...(timed ? { hour: "numeric", minute: "2-digit" } : { timeZone: "UTC" }) }).format(new Date(timed ? when : `${when}T12:00:00Z`));
    if (item.source === "calendar") return date;
    const u = urgency(item, today);
    return u === "overdue" ? this.t("card.todo_overdue", { date }) : u === "today" ? this.t("card.todo_today") : this.t("card.todo_due", { date });
  }

  /** A list of what needs doing, with Done for to-do items (HA's todo.update_item). */
  private renderTodo(items: Item[]) {
    if (!items.length) return nothing;
    const today = this.today();
    // a line that only names an entity (how the item was placed) isn't shown
    const shown = (d?: string) => d?.split("\n").filter((l) => !/^\s*[a-z_]+\.[a-z0-9_]+\s*$/.test(l)).join("\n").trim();
    return html`<section class="todo">
      <h3>${this.t("card.todo_title")}</h3>
      <ul class="todo-items">
        ${items.map((i) => {
          const u = urgency(i, today);
          const text = shown(i.description);
          return html`<li class=${i.source === "todo" && (u === "overdue" || u === "today") ? "pressing" : ""} data-item=${i.uid ?? i.summary}>
            <div class="task-head">
              <span><ha-icon icon=${i.source === "todo" ? "mdi:clipboard-check-outline" : "mdi:calendar-star"}></ha-icon><strong>${i.summary}</strong> <span class="when">${this.itemWhen(i, today)}</span></span>
              ${i.source === "todo" && i.uid ? html`<button class="todo-done" @click=${() => void this.todoDone(i)}><ha-icon icon="mdi:check"></ha-icon>${this.t("card.todo_done")}</button>` : nothing}
            </div>
            ${text ? renderMarkdown(text) : nothing}
          </li>`;
        })}
      </ul>
    </section>`;
  }

  private async todoDone(item: Item) {
    if (!this.hass || !item.uid) return;
    await this.hass.callService("todo", "update_item", { item: item.uid, status: "completed" }, { entity_id: item.list });
    this.note(this.t("card.todo_done_note", { item: item.summary }));
  }

  // ----- search: rooms and what the house book knows -----

  private renderSearch() {
    if (!this.house || this._walking || !hasEntries(this.house)) return nothing;
    // below the clock and the weather, where they are
    const top = 8 + (this.config.clock ? 40 : 0) + (this.weather ? 44 : 0);
    const s = this._search;
    // (without its button, an action can still open it)
    if (!s && this.config.search === false) return nothing;
    if (!s) return html`<button class="search-open" style="top:${top}px" title=${this.t("card.search")} aria-label=${this.t("card.search")} @click=${() => this.openSearch()}><ha-icon icon="mdi:magnify"></ha-icon></button>`;
    return html`<div class="search" style="top:${top}px" role="search">
      <div class="search-field">
        <ha-icon icon="mdi:magnify"></ha-icon>
        <input
          .value=${s.query}
          placeholder=${this.t("card.search_placeholder")}
          aria-label=${this.t("card.search")}
          @input=${(e: Event) => this.findInHouse((e.target as HTMLInputElement).value)}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === "Escape") this._search = null;
            else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const n = s.results.length;
              if (n) this._search = { ...s, active: (s.active + (e.key === "ArrowDown" ? 1 : n - 1)) % n };
            } else if (e.key === "Enter" && s.results[s.active]) void this.goTo(s.results[s.active]);
          }}
        />
        <button class="search-close" title=${this.t("popup.close")} aria-label=${this.t("popup.close")} @click=${() => (this._search = null)}><ha-icon icon="mdi:close"></ha-icon></button>
      </div>
      ${s.results.length
        ? html`<ul class="search-results">
            ${s.results.map(
              (f, i) => html`<li>
                <button class=${i === s.active ? "active" : ""} @click=${() => void this.goTo(f)}>
                  <ha-icon icon=${f.kind === "room" ? "mdi:floor-plan" : f.kind === "opening" ? "mdi:door" : "mdi:book-information-variant"}></ha-icon>
                  <span class="found">
                    <span class="found-name">${f.name}</span>
                    ${f.where ? html`<span class="found-where">${f.where}</span>` : nothing}
                    ${f.snippet ? html`<span class="found-snippet">${f.snippet}</span>` : nothing}
                  </span>
                </button>
              </li>`,
            )}
          </ul>`
        : s.query.trim()
          ? html`<p class="search-none">${this.t("card.search_none")}</p>`
          : nothing}
    </div>`;
  }

  private openSearch() {
    this._search = { query: "", results: [], active: 0 };
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLInputElement>(".search input")?.focus());
  }

  private findInHouse(query: string) {
    if (!this.house) return;
    const results = searchHouse(
      this.house,
      query,
      {
        room: (levelId, roomId) => {
          const placed = this.rooms.find((r) => r.key === `${levelId}/${roomId}`);
          const room = this.house!.levels.find((l) => l.id === levelId)?.rooms.find((r) => r.id === roomId);
          return placed ? this.roomName(placed) : (room?.name ?? roomId);
        },
        level: (levelId) => this.levelName(levelId),
        item: (info, type) => this.infoName(info, type),
      },
      !!this.hass?.user?.is_admin,
    );
    this._search = { query, results, active: 0 };
  }

  /** A result: its floor, then its entry (a piece, a door) or its room's panel. */
  private async goTo(f: Found) {
    this._search = null;
    if (this.floorsOf(this.house).length > 1 && this._level !== f.levelId) await this.selectLevel(f.levelId);
    const room = `${f.levelId}/${f.roomId}`;
    if (f.kind === "room") this.openPopup(room);
    else if (f.info) this.openInfo(f.info, f.type, f.entity, room);
  }

  // ----- the house book: what to know about a piece, a door/window or a room -----

  /** An entry as this viewer may see it: a private one only for admins (HA sends it to no one else anyway). */
  private seenInfo(info: InfoInput | undefined): InfoInput | undefined {
    return info && (!info.private || this.hass?.user?.is_admin) ? info : undefined;
  }

  /** An entry's name: its own, else what it is ("Door", "Shelf"). */
  private infoName(info: InfoInput, kind?: string) {
    if (info.name) return info.name;
    if (kind && ["window", "door", "garage_door", "opening"].includes(kind)) return this.t(`editor.opening_${kind}` as StringKey);
    return kind ? this.t(`furniture.${kind}` as StringKey) : this.t("card.info_title");
  }

  /** Opens a piece's or door's entry; from a room's list, with a way back to the room. */
  private openInfo(info: InfoInput, kind?: string, entity?: string, back?: string) {
    this._popup = { key: `info:${kind ?? ""}`, name: this.infoName(info, kind), info: { info, ...(entity ? { entity } : {}), ...(back ? { back } : {}) }, sections: [] };
  }

  /** How often or when a task is, in words, and when it is next if that is known. */
  private taskText(task: TaskInput) {
    const when = taskWhen(task);
    const lang = this.hass?.locale?.language;
    const day = (y: number, m: number, d: number, year: boolean) =>
      new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d, 12)));
    let text = "";
    if (when && "every" in when) text = when.every === 1 ? this.t(`card.task_every_1${when.unit}` as StringKey) : this.t(`card.task_every_${when.unit}` as StringKey, { n: when.every });
    else if (when && "yearly" in when) text = this.t("card.task_yearly", { date: day(2000, when.yearly[0], when.yearly[1], false) });
    else if (when && "once" in when) text = this.t("card.task_once", { date: day(...when.once, true) });
    const next = when && "yearly" in when ? nextDue(task, new Date()) : null;
    return { text, next: next ? this.t("card.task_next", { date: day(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), true) }) : "" };
  }

  /** An entry's notes (those that apply now, the most pressing first), facts, tasks and links. */
  private renderInfo(info: InfoInput, entity?: string) {
    const hass = this.hass;
    const notes = notesNow(info, { isOn: (e) => ON_STATES.includes(hass?.states[e]?.state ?? ""), now: new Date(), south: (hass?.config?.latitude ?? 0) < 0, admin: !!hass?.user?.is_admin });
    const facts = Object.entries(info.facts ?? {});
    const st = entity ? hass?.states[entity] : undefined;
    const format = (hass as unknown as { formatEntityState?: (s: unknown) => string } | undefined)?.formatEntityState;
    return html`<div class="house-book">
      ${info.private ? html`<p class="private"><ha-icon icon="mdi:lock-outline"></ha-icon>${this.t("card.info_private")}</p>` : nothing}
      ${this.renderTodo(this.itemsAt(info))}
      ${entity
        ? html`<div class="info-entity">
            <span>${this.entityName(entity)}${st ? html` · ${format ? format(st) : st.state}` : nothing}</span>
            <button @click=${() => this.moreInfo(entity)}>${this.t("card.info_details")}</button>
          </div>`
        : nothing}
      ${notes.map(
        (n) => html`<section class="book-note ${n.live ? "live" : ""}">
          ${n.live || n.title ? html`<h3>${n.live ? html`<ha-icon icon="mdi:alert"></ha-icon>` : nothing}${n.title ?? this.t("card.info_now")}</h3>` : nothing}
          ${renderMarkdown(n.text)}
        </section>`,
      )}
      ${info.photos?.length
        ? html`<div class="photos">
            ${info.photos.map((f) => html`<a href=${photoSrc(f)} target="_blank" rel="noopener"><img src=${photoSrc(f)} alt="" loading="lazy" /></a>`)}
          </div>`
        : nothing}
      ${facts.length
        ? html`<section>
            <h3>${this.t("card.info_facts")}</h3>
            <dl class="facts">${facts.map(([k, v]) => html`<dt>${k}</dt><dd>${String(v)}</dd>`)}</dl>
          </section>`
        : nothing}
      ${info.tasks?.length
        ? html`<section>
            <h3>${this.t("card.info_tasks")}</h3>
            <ul class="tasks">
              ${info.tasks.map((task) => {
                const { text, next } = this.taskText(task);
                return html`<li>
                  <strong>${task.task}</strong> <span class="when">${text}${next ? html` · ${next}` : nothing}</span>
                  ${task.steps ? renderMarkdown(task.steps) : nothing}
                </li>`;
              })}
            </ul>
          </section>`
        : nothing}
      ${info.links?.length
        ? html`<section>
            <h3>${this.t("card.info_links")}</h3>
            <ul class="links">
              ${info.links.map((l) => html`<li><a href=${l.url} target="_blank" rel="noopener noreferrer"><ha-icon icon="mdi:open-in-new"></ha-icon>${l.title ?? l.url}</a></li>`)}
            </ul>
          </section>`
        : nothing}
    </div>`;
  }

  /** A room's own entry and the list of what in it has one, above its cards. */
  private renderAbout(p: Popup) {
    const about = p.about!;
    return html`${about.info ? html`<section class="about">${this.renderInfo(about.info)}</section>` : nothing}
      ${about.items.length
        ? html`<section class="in-room">
            <h3>${this.t("card.info_in_room")}</h3>
            <div class="described">
              ${about.items.map(
                (d) => html`<button class="described-item" @click=${() => this.openInfo(d.info, undefined, d.entity, p.key)}>
                  <ha-icon icon="mdi:book-information-variant"></ha-icon><span>${d.name}</span>
                </button>`,
              )}
            </div>
          </section>`
        : nothing}`;
  }

  /** What had the focus before a panel opened. */
  private focusBefore: HTMLElement | null = null;

  /** Into the open panel, at its start (Tab past its end comes round here too: the house behind it is out of reach). */
  private focusPopup = () => this.renderRoot.querySelector<HTMLElement>(".popup")?.focus({ preventScroll: true });

  private closePopup() {
    this._popup = null;
    this.popupCards = [];
  }

  /**
   * Creates HA's own cards inside the popup. Card types HA loads lazily are loaded
   * first: some (media control) misbehave when they connect before their config arrives.
   */
  private async fillPopup() {
    if (!this._popup || !this.hass) return;
    const popup = this._popup;
    const helpers = await window.loadCardHelpers?.();
    if (!helpers || this._popup !== popup) return;
    const types = [...new Set(popup.sections.flatMap((s) => s.cards.map((c) => String(c.type))))];
    await Promise.all(types.map((type) => preloadCard(helpers, type)));
    if (this._popup !== popup) return;
    this.popupCards = [];
    const containers = this.renderRoot.querySelectorAll<HTMLElement>(".popup .cards");
    // (another floor or kind in the menu: nothing of the last one stays)
    if (popup.menu) for (const c of containers) c.replaceChildren();
    for (const [i, section] of popup.sections.entries()) {
      const container = containers[i];
      if (!container) continue;
      // the menu may list a whole house: room by room, so it opens at once on a weak tablet too
      if (popup.menu && i) await new Promise((r) => setTimeout(r));
      if (this._popup !== popup) return;
      container.replaceChildren(
        ...section.cards.map((config) => {
          const el = helpers.createCardElement(config);
          el.classList.add(...spanClasses(config, popup.layout));
          el.hass = this.hass;
          this.popupCards.push(el);
          return el;
        }),
      );
    }
    this.stopPlacing?.();
    this.stopPlacing = null;
    const own = this.placing && this.ownCards;
    if (!own) return;
    this.stopPlacing = placeCards(own.grid, own.cards, (card) => spanClasses(card, popup.layout), { change: (cards) => this.placing?.change(cards), pick: (i, tapped) => this.placing?.pick(i, tapped) });
    this.markPicked();
  }

  private hoverLevel(index: number | null) {
    // the side view and a section show every floor as it is
    if (this._side || this._section) return;
    // plans don't lift floors (side by side, nothing is above anything)
    if (!this.renderer || this.transitioning || index === this._hover || this.plan || this.config.floors === "all") return;
    this._hover = index;
    void this.renderer.setHover(index);
  }

  private get interactive() {
    return this.config.interactive === true;
  }

  /** Section buttons: in 3D (cut in 3D) and on a plan of one floor (cut flat, drawn like the plan). */
  private get showsSections() {
    return !this._walking && !(this.plan && this.config.floors === "all");
  }

  /** A section shown, others to go to, and dragging doesn't turn the house: a swipe goes on to the next. */
  private get swipesSections() {
    return !!this._section && !this.interactive && (this.house?.sections.length ?? 0) > 1;
  }

  private onPointerDown(e: PointerEvent) {
    if (this._walking) {
      // walking: drag to look around
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      this.lookFrom = { x: e.clientX, y: e.clientY };
      return;
    }
    // a plan: a sideways swipe goes to the next floor (phones have little room for buttons);
    // a section (when dragging doesn't turn the house): to the next section
    if ((this.plan || this.swipesSections) && e.isPrimary) this.swipeFrom = { x: e.clientX, y: e.clientY, at: Date.now() };
    // a long press on a linked piece opens its details (colours for a lamp), turning or not
    clearTimeout(this.holdTimer);
    if (this.renderer && !this.transitioning) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const [x, y] = [e.clientX - rect.left, e.clientY - rect.top];
      const hit = this.renderer.pickPiece(x, y);
      const piece = !!hit?.entity || !!this.seenInfo(hit?.info);
      // (elsewhere the room's: a finger's, not the second of a pinch; a mouse has its right button, and may turn the house slowly)
      const room = piece || !e.isPrimary || e.pointerType === "mouse" ? null : this.renderer.pick(x, y);
      if (piece || room) {
        const from = { x: e.clientX, y: e.clientY };
        this.holdFrom = from;
        this.holdTimer = window.setTimeout(() => {
          if (this.holdFrom !== from) return;
          this.swallowClick = true;
          if (room) this.roomAct(room, "hold");
          else this.holdPiece(hit!);
        }, 550);
      }
    }
    if (!this.interactive || !this.renderer || this.transitioning) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) {
      this.dragDistance = 0;
      this.dragged = false;
    }
    if (this.pointers.size === 2) this.pinch = this.pinchDistance();
  }

  private pinchDistance() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private onPointerMove(e: PointerEvent) {
    if (this._walking) {
      if (!this.lookFrom || !this.renderer?.walking) return;
      const v = this.renderer.walking;
      this.renderer.setWalk({ ...v, yaw: v.yaw - (e.clientX - this.lookFrom.x) * 0.25, pitch: Math.max(-60, Math.min(60, v.pitch + (e.clientY - this.lookFrom.y) * 0.2)) });
      this.lookFrom = { x: e.clientX, y: e.clientY };
      return;
    }
    if (this.holdFrom && Math.hypot(e.clientX - this.holdFrom.x, e.clientY - this.holdFrom.y) > 8) {
      clearTimeout(this.holdTimer);
      this.holdFrom = null;
    }
    if (!this.renderer || this.transitioning) return;
    const last = this.pointers.get(e.pointerId);
    if (last) {
      // dragging: one pointer turns, two pointers zoom and move
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size >= 2) {
        const d = this.pinchDistance();
        if (this.pinch > 0) this.renderer.zoomBy(d / this.pinch);
        this.pinch = d;
        // both fingers moving together move the view: each finger's move counts half
        this.renderer.panBy(dx / this.pointers.size, dy / this.pointers.size);
        this.dragged = true;
      } else {
        this.dragDistance += Math.abs(dx) + Math.abs(dy);
        if (this.dragDistance < 6) return;
        this.dragged = true;
        this.hoverLevel(null);
        // the near side goes along with the hand, unless the card says otherwise
        const way = ["both", e.pointerType === "touch" ? "touch" : "mouse"].includes(this.config.reverse_drag ?? "none") ? -1 : 1;
        this.renderer.orbit(way * dx * 0.35, dy * 0.25);
      }
      this.afterCameraMove();
      return;
    }
    // hover: mouse only, touch screens have none
    if (e.pointerType !== "mouse") return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    cancelAnimationFrame(this.hoverFrame);
    this.hoverFrame = requestAnimationFrame(() => {
      this.hoverLevel(this.renderer?.levelAt(x, y) ?? null);
      this.showTip(x, y);
    });
  }

  /**
   * The tooltip for the piece under the mouse: a linked one's name, state and since when; one
   * with something to know about it (the house book) its name and the start of its note.
   */
  private showTip(x: number, y: number) {
    const hit = this.config.tooltips === false || this.transitioning ? null : (this.renderer?.pickPiece(x, y) ?? null);
    // a private house book entry is for admins only
    const info = hit?.info && (!hit.info.private || this.hass?.user?.is_admin) ? hit.info : undefined;
    const entity = hit?.entity;
    const st = entity ? this.hass?.states[entity] : undefined;
    // the note's first line without its Markdown, short
    const firstLine = (t: string) => {
      const line = plainText(t.split("\n").find((l) => l.trim()) ?? "");
      return line.length > 80 ? `${line.slice(0, 79)}…` : line;
    };
    if (entity && st) {
      const format = (this.hass as unknown as { formatEntityState?: (s: unknown) => string }).formatEntityState;
      const text = `${info?.name ?? this.entityName(entity)} · ${format ? format(st) : this.detailText({ entity, name: "" }, "") || st.state}`;
      const sub = st.last_changed ? this.since(st.last_changed) : "";
      this._tip = { x, y, text, sub };
      return;
    }
    // the most pressing note now: one whose entity is on (a leak) first, then the season's, then the plain one
    const note = notesNow(info, {
      isOn: (e) => ON_STATES.includes(this.hass?.states[e]?.state ?? ""),
      now: new Date(),
      south: (this.hass?.config?.latitude ?? 0) < 0,
      admin: !!this.hass?.user?.is_admin,
    })[0];
    const said = note ? `${note.live ? "⚠ " : ""}${note.title ? `${note.title}: ` : ""}${firstLine(note.text)}` : "";
    if (info?.name || said) this._tip = { x, y, text: info?.name ?? said, sub: info?.name ? said : "" };
    else if (this._tip) this._tip = null;
  }

  /** "5 minutes ago", in the HA language. */
  private since(iso: string) {
    const s = (Date.parse(iso) - Date.now()) / 1000;
    if (!Number.isFinite(s)) return "";
    const rtf = new Intl.RelativeTimeFormat(this.hass?.locale?.language ?? "en", { numeric: "auto" });
    const a = Math.abs(s);
    const [v, unit]: [number, Intl.RelativeTimeFormatUnit] = a < 60 ? [s, "second"] : a < 3600 ? [s / 60, "minute"] : a < 86400 ? [s / 3600, "hour"] : [s / 86400, "day"];
    return this.t("card.tip_changed", { when: rtf.format(Math.round(v), unit) });
  }

  private onPointerUp(e: PointerEvent) {
    if (this._walking) {
      this.lookFrom = null;
      return;
    }
    const sw = this.swipeFrom;
    this.swipeFrom = null;
    if (sw && this.swipesSections && this.house && e.type === "pointerup") {
      const dx = e.clientX - sw.x;
      const dy = e.clientY - sw.y;
      if (Math.abs(dx) > 60 && Math.abs(dy) < Math.abs(dx) / 2 && Date.now() - sw.at < 800) {
        // left: the next section, right: the one before
        const sections = this.house.sections;
        const next = sections[sections.findIndex((s) => s.id === this._section) + (dx < 0 ? 1 : -1)];
        if (next) {
          this.swallowClick = true;
          void this.selectSection(next.id);
        }
      }
    } else if (sw && this.plan && this.house && e.type === "pointerup") {
      const dx = e.clientX - sw.x;
      const dy = e.clientY - sw.y;
      if (Math.abs(dx) > 60 && Math.abs(dy) < Math.abs(dx) / 2 && Date.now() - sw.at < 800) {
        // left: the floor above, right: the floor below
        const levels = this.floorsOf(this.house);
        const i = levels.findIndex((l) => l.id === this._level);
        const next = levels[i + (dx < 0 ? 1 : -1)];
        if (next) {
          this.swallowClick = true;
          void this.selectLevel(next.id);
        }
      }
    }
    clearTimeout(this.holdTimer);
    this.holdFrom = null;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = 0;
  }

  private onWheel(e: WheelEvent) {
    if (!this.interactive || !this.renderer || this.transitioning) return;
    e.preventDefault();
    // a trackpad: pinching sends ctrl + wheel (zoom), two fingers scroll in small or sideways steps (move);
    // a mouse wheel clicks in big whole steps (zoom)
    const wheel = e.deltaMode !== 0 || (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50);
    if (e.ctrlKey || wheel) this.renderer.zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    else this.renderer.panBy(-e.deltaX, -e.deltaY);
    this.afterCameraMove();
  }

  /** A right click is a long press: a linked piece's details, else what the room does. */
  private onContextMenu(e: MouseEvent) {
    if (!this.renderer || this.transitioning) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const [x, y] = [e.clientX - rect.left, e.clientY - rect.top];
    const hit = this.renderer.pickPiece(x, y);
    const piece = !!hit && (!!hit.entity || !!this.seenInfo(hit.info));
    const room = piece ? null : this.renderer.pick(x, y);
    if (!piece && !room) return;
    e.preventDefault();
    clearTimeout(this.holdTimer);
    if (room) this.roomAct(room, "hold");
    else this.holdPiece(hit!);
  }

  /** A long press on a piece: its house-book entry (with a way to HA's details), else HA's details. */
  private holdPiece(hit: { entity?: string; info?: InfoInput; kind?: string }) {
    const book = this.seenInfo(hit.info);
    if (book) this.openInfo(book, hit.kind, hit.entity);
    else if (hit.entity) this.hold(hit.entity);
  }

  private async onDoubleClick() {
    clearTimeout(this.clickTimer);
    if (!this.interactive || !this.renderer || this.transitioning) return;
    await this.flyBack();
  }

  /** Back to the start view of the floor (or house) shown, its labels away meanwhile. */
  private async flyBack() {
    this.transitioning = true;
    this.clearLabels();
    await this.resetView();
    this.transitioning = false;
    this.placeLabels();
    this.dispatchEvent(new CustomEvent("homeslice-rendered"));
  }

  /** Labels follow the camera; the readout shows the angle for a while. */
  private afterCameraMove() {
    cancelAnimationFrame(this.hoverFrame);
    this.hoverFrame = requestAnimationFrame(() => {
      this.placeLabels();
      const o = this.renderer!.orientation;
      const zoom = this.renderer!.zoom;
      this._readout = this.t("card.camera", { azimuth: Math.round(o.azimuth), elevation: Math.round(o.elevation) }) + (Math.abs(zoom - 1) > 0.01 ? ` · ${formatNumber(this.hass?.locale, zoom, 1)}×` : "");
      clearTimeout(this.readoutTimer);
      this.readoutTimer = window.setTimeout(() => (this._readout = ""), 2500);
    });
  }

  private onCanvasClick(e: MouseEvent) {
    if (this.swallowClick) {
      // the end of a long press
      this.swallowClick = false;
      return;
    }
    if (this.dragged) {
      this.dragged = false;
      return;
    }
    if (!this.renderer || this.transitioning) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    // a piece linked to an entity: lamps and switches toggle, the rest show their details;
    // one with only a house-book entry (a valve, a fuse box) shows that
    const hit = this.renderer.pickPiece(e.clientX - rect.left, e.clientY - rect.top);
    const entity = hit?.entity;
    const book = this.seenInfo(hit?.info);
    const use = entity ? () => this.useEntity(entity) : book ? () => this.openInfo(book, hit?.kind) : null;
    if (use) {
      clearTimeout(this.clickTimer);
      // (with a free camera, wait: a second click makes it a double-click)
      if (!this.interactive) use();
      else this.clickTimer = window.setTimeout(use, 250);
      return;
    }
    const key = this.renderer.pick(e.clientX - rect.left, e.clientY - rect.top);
    if (!key) return;
    // wait a moment: a second click makes it a double-click (reset view), not a popup
    clearTimeout(this.clickTimer);
    if (!this.interactive) this.roomAct(key, "tap");
    else this.clickTimer = window.setTimeout(() => this.roomAct(key, "tap"), 250);
  }

  // ----- drawing -----

  /** What lies over the house for good, as it is with nothing opened (a list, the search): the house keeps clear of it. */
  private coveredNow: Rect[] = [];
  private covered(wrap: HTMLElement): Rect[] {
    if (this._search || this._layersOpen || this._openGroup !== null || this._walking || this._replay) return this.coveredNow;
    this.placeControls();
    const w = wrap.getBoundingClientRect();
    const boxes = this.renderRoot.querySelectorAll("nav.levels, .controls[data-corner], .shortcuts, .clock, .weather, .search-open, .card-overlay.front:not(.hidden)");
    return (this.coveredNow = [...boxes].flatMap((el) => {
      const r = el.getBoundingClientRect();
      return r.width && r.height ? [{ left: Math.floor(r.left - w.left), top: Math.floor(r.top - w.top), right: Math.ceil(r.right - w.left), bottom: Math.ceil(r.bottom - w.top) }] : [];
    }));
  }

  /** Renders at most once per animation frame, and only when asked to. */
  private scheduleDraw() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      const wrap = this.renderRoot.querySelector<HTMLElement>(".wrap");
      if (!wrap || !this.renderer || this.transitioning) return;
      const width = wrap.clientWidth;
      if (!width) return;
      this._narrow = width <= 640;
      // follow the house's shape, but never taller than the space left below the card's top
      const below = this.renderRoot.querySelector<HTMLElement>(".summaries-below")?.offsetHeight ?? 0;
      const available = window.innerHeight - Math.max(0, wrap.getBoundingClientRect().top) - 16 - below;
      const height = this.config.height ?? Math.max(200, Math.min(Math.round(width / this.renderer.aspect), available));
      wrap.style.height = `${height}px`;
      this.renderer.keepClear(this.covered(wrap));
      this.renderer.render(width, height);
      this.placeLabels();
      this.dispatchEvent(new CustomEvent("homeslice-rendered"));
    });
  }

  private placeRobotLabels() {
    const hide = this.config.hide;
    this._robotLabels = this.robotLabels().filter((r) => !hide?.length || !hiddenEntity(hide, r.entity));
  }

  /** Takes everything off that is placed over the house: while the view moves, it would stay behind. */
  private clearLabels() {
    this._labels = [];
    this._lampButtons = [];
    this._energyLabels = [];
    this._robotLabels = [];
    this._dockAlerts = [];
    this._badges = [];
    this._openingBadges = [];
    this._ruleMarks = [];
    this._sunTimes = [];
    this._people = [];
  }

  private placeLabels() {
    if (!this.renderer || !this.hass) return;
    if (this._walking) {
      // at eye level the house speaks for itself
      this.clearLabels();
      return;
    }
    const roofed = this.renderer.roofVisible();
    const hide = this.config.hide;
    const hideLights = hide?.includes("light") ?? false;
    const shown = <T extends { entity: string }>(items: T[]) => (hide?.length ? items.filter((i) => !hiddenEntity(hide, i.entity)) : items);
    const labels: Label[] = [];
    // (a room in several parts has one label, on its main part if that shows; what stands apart
    // from it on that floor, a front yard, has the name too, unless it is tiny)
    const labelled = new Map<PlacedRoom[], PlacedRoom[]>();
    const tiny = (r: PlacedRoom) => r.parts.reduce((n, x) => n + (x.named === r.named ? Math.abs(signedArea(x.room.polygon)) : 0), 0) < NAMED_PIECE;
    const addLabel = (r: PlacedRoom, p: { x: number; y: number }) => {
      const before = labelled.get(r.parts);
      labelled.set(r.parts, [...(before ?? []), r.named]);
      const lights = this.roomLights(r.key);
      const name = this.roomName(r);
      const title = this.ownRoom(r).name === false ? null : (r.parts[0].room.displayName ?? name);
      if (before) {
        if (title !== null) labels.push({ key: r.key, levelIndex: r.levelIndex, ...p, name, title, values: [], lux: null, presence: false, alerts: [], hasLights: false, on: false });
        return;
      }
      const l: Label = {
        key: r.key,
        levelIndex: r.levelIndex,
        ...p,
        name,
        title,
        values: this.roomValues(r),
        lux: this.luxText(r),
        ...this.wholeSensors(r),
        hasLights: lights.length > 0 && !hideLights,
        on: lightsLook(this.hass!, lights) !== null,
      };
      // (without a name there may be nothing to show)
      if (l.title !== null || l.hasLights || hasReadings(l)) labels.push(l);
    };
    // the side view: a label in each drawn room, a little over its floor
    const side = this._side ? this.sideDrawingFor(this._side) : null;
    const cut = this.renderer.sectionShown;
    const shows = cut ? this.renderer.sectionRoomsShown : null;
    for (const r of [...this.rooms].sort((a, b) => a.parts.indexOf(a) - b.parts.indexOf(b))) {
      const before = labelled.get(r.parts);
      if (before && (side || before[0].levelId !== r.levelId || before.includes(r.named) || tiny(r))) continue;
      if (side) {
        const box = side.rooms.find((x) => x.key === r.key);
        if (!box) continue;
        const p = this.sideToScreen(side, (box.x0 + box.x1) / 2, box.y0 + Math.min(1.2, (box.y1 - box.y0) / 2));
        addLabel(r, p);
        continue;
      }
      if (!this.renderer.isLevelVisible(r.levelId)) continue;
      // with a level focused, only that level gets labels
      if (this._level && r.levelId !== this._level) continue;
      // under the roof nothing can be seen
      if (roofed && !this._section && !this._side && r.levelIndex === this.house!.levels.length - 1) continue;
      // a section labels the rooms it shows (not rooms behind them: their labels would pile up
      // on theirs)
      if (shows && !shows.has(r.key)) continue;
      const at = this.renderer.sectionShown ? this.renderer.sectionLabelPoint(r.levelId, r.room.id, r.room.polygon) : r.point;
      const p = at && this.overFloor(r.levelId, at, 0.05);
      if (!p) continue;
      addLabel(r, p);
    }
    if (side) {
      // the drawing has rooms only: the rest of the overlays wait for the 3D house
      this.clearLabels();
      this._labels = labels;
      return;
    }
    this._labels = labels;
    // single lamps on the focused level, in rooms with more than one
    const buttons: LampButton[] = [];
    // (a card of rooms on one floor: they are always in focus)
    const floors = this.config.rooms?.length ? this.floorsOf(this.house) : [];
    const focused = this._level ?? (floors.length === 1 ? floors[0].id : null);
    if (focused && this.renderer.isLevelVisible(focused) && !hideLights) {
      const perRoom = new Map<string, number>();
      const roomKey = (l: PlacedLight) => this.rooms.find((r) => r.key === `${l.levelId}/${l.roomId}`)?.parts[0].key ?? "";
      for (const l of this.lamps) perRoom.set(roomKey(l), (perRoom.get(roomKey(l)) ?? 0) + 1);
      // lamp groups: one button for the lamps one light feeds (pieces on a group entity) and
      // for those a lamp names in `with`; theirs go
      const here = this.lamps.filter((l) => l.levelId === focused);
      const inGroup = new Set(here.flatMap((l) => l.with ?? []));
      const byEntity = new Map<string, typeof here>();
      for (const l of here) {
        if (inGroup.has(l.entity) || (perRoom.get(roomKey(l)) ?? 0) < 2) continue;
        byEntity.set(l.entity, [...(byEntity.get(l.entity) ?? []), l]);
      }
      for (const [entity, list] of byEntity) {
        // at the lamp itself (a pendant near the ceiling, a floor lamp's shade), so it sits on
        // the lamp from any angle, not on the floor below it; a group at its lamps' middle
        const l = list[0];
        const at: Vec2 = [list.reduce((s, x) => s + x.at[0], 0) / list.length, list.reduce((s, x) => s + x.at[1], 0) / list.length];
        const p = this.renderer.project(l.levelId, at, Math.max(...list.map((x) => this.lampHeight(x))));
        if (!p) continue;
        // keep clear of the room's label (lamp button over the name, centred on its point)
        // (if it shows: hidden labels are those without an alert)
        const label = labels.find((x) => x.key === `${l.levelId}/${l.roomId}` && (!this.labelsHidden || x.alerts.length));
        if (label && Math.abs(p.x - label.x) < 62 && Math.abs(p.y - label.y) < 64) p.y = label.y + (p.y < label.y ? -64 : 54);
        const entities = [...new Set([entity, ...list.flatMap((x) => x.with ?? [])])];
        const state = this.hass.states[entity];
        buttons.push({ entity, entities, ...p, name: entityName(this.hass, state) ?? entity, on: entities.some((e) => this.hass!.states[e]?.state === "on") });
      }
    }
    this._lampButtons = buttons;
    this._energyLabels = this.energyLabels();
    this.placeRobotLabels();
    this._dockAlerts = shown(this.dockAlerts());
    this._badges = shown([...this.pieceBadges(), ...this.attentionBadges(), ...this.keepClear([...this.signalBadges(), ...this.accessPointBadges()])]);
    this._openingBadges = shown(this.openingBadges());
    this._ruleMarks = shown(this.ruleMarks());
    this._sunTimes = this.sunTimeLabels();
    // a person's marker is keyed by the person entity
    this._people = this.personLabels().filter((p) => !hiddenEntity(hide, p.key));
    this.updateSummaries();
  }

  /** The floors, top floor first, the whole house, and the sections; or only the floors named (`overview`: the whole house). */
  private floorChoices(item: Control = "floors"): Choice[] {
    const house = this.house;
    if (!house || this._side) return [];
    const levels = this.floorsOf(house).reverse();
    const go = (id: string | null) => () => this.goToFloor(id);
    const said = (name: string, short?: string) => (short && isIcon(short) ? { name, icon: short } : { name, text: short ?? name });
    const only = typeof item === "object" && "floors" in item && Array.isArray(item.floors) ? item.floors : undefined;
    return [
      ...(levels.length > 1 ? levels : []).map((l) => ({
        oneOf: "floors" as const,
        id: l.id,
        ...said(this.levelName(l.id), l.displayName),
        active: this._level === l.id,
        hovered: this._hover === l.index,
        pick: go(l.id),
        hover: (on: boolean) => this.hoverLevel(on ? l.index : null),
      })),
      ...(this.config.mode === "tilted" || levels.length < 2 ? [] : [{ oneOf: "floors" as const, id: "overview", ...said(this.t("card.all_floors"), house.displayName), active: this._level === null && !this._section, pick: go(null) }]),
      ...(this.showsSections && !only ? house.sections : []).map((s) => ({ id: `section:${s.id}`, name: s.name, text: s.name, icon: "mdi:box-cutter", title: this.t("card.section"), active: this._section === s.id, pick: () => void this.selectSection(s.id) })),
    ].filter((c) => !only || only.includes(c.id));
  }

  /** The floor buttons in their usual place. */
  private renderFloors(item: Control | undefined) {
    const choices = item ? this.floorChoices(item) : [];
    if (!choices.length) return nothing;
    return html`<nav class="levels" ?inert=${!!this._popup}>${choices.map((c) => this.choiceButton(c))}</nav>`;
  }

  private modeChoices(modes: Mode[]): Choice[] {
    const icons: Record<Mode, string> = { "3d": "mdi:cube-outline", tilted: "mdi:perspective-more", plan: "mdi:floor-plan", side: "mdi:view-sequential-outline" };
    return modes.map((m) => ({ oneOf: "modes", id: `mode:${m}`, name: this.t(`card.mode_${m}`), text: this.t(`card.mode_${m}`), icon: icons[m], active: (this.config.mode ?? "3d") === m, pick: () => this.choose({ mode: m }) }));
  }

  private lookChoices(looks: LookName[]): Choice[] {
    const icons: Record<LookName, string> = { day: "mdi:weather-sunny", night: "mdi:weather-night", auto: "mdi:theme-light-dark", white: "mdi:circle-outline", blueprint: "mdi:pencil-ruler" };
    return looks.map((l) => ({ oneOf: "looks", id: `look:${l}`, name: this.t(`card.look_${l}`), icon: icons[l], active: (this.config.look ?? "day") === l, pick: () => this.choose({ look: l }) }));
  }

  /** A button of one's own; tapped again, what it set is as the card says. */
  private presetChoices(p: Preset): Choice[] {
    const level = this.levelNamed(p.level);
    if (!this.house || level === false) return [];
    const own = (action: "tap" | "hold") => () => this.act(p, action);
    const actions = { ...(p.tap_action ? { pick: own("tap") } : {}), ...(p.hold_action ? { hold: own("hold") } : {}) };
    if (p.room !== undefined) return this.roomChoices([p.room], p.show, p.buttons).slice(0, 1).map((c) => ({ ...c, ...(p.name ? { name: p.name, text: p.name } : {}), ...(p.icon ? { icon: p.icon, parts: roomParts(["icon", ...showOf(p.show, p.buttons)], !!c.lights, !!c.blinds) } : {}), ...actions }));
    if (p.popup !== undefined) {
      const content = typeof p.popup === "string" ? this.config.popups?.[p.popup] : p.popup;
      if (!content) return [];
      const name = p.name ?? content.name ?? (typeof p.popup === "string" ? p.popup : "");
      return [{ id: `popup:${name || p.icon}`, name, icon: p.icon, ...(name && (p.name || !p.icon) ? { text: name } : {}), pick: () => this.openCards(p.popup!, name), ...actions }];
    }
    if (p.tap_action) return [{ id: `own:${p.name ?? p.icon}`, name: p.name ?? "", icon: p.icon, ...(p.name ? { text: p.name } : {}), pick: own("tap"), ...actions }];
    const sets = SETTABLE.filter((k) => p[k] !== undefined);
    if (p.buttons && level === undefined && !sets.length) return [{ id: `own:${p.name ?? p.icon}`, name: p.name ?? "", icon: p.icon, ...(p.name ? { text: p.name } : {}), idle: !p.hold_action, pick: () => {}, ...actions }];
    const usual = { mode: "3d", look: "day" } as Record<string, unknown>;
    const is = (k: keyof Shown) => (this.config[k] || usual[k] || false) === (p[k] || usual[k] || false);
    const active = (level === undefined || (this._level === level && !this._section)) && sets.every(is);
    const named = [
      ...(level === undefined ? [] : [level === null ? this.t("card.all_floors") : this.levelName(level)]),
      ...(p.mode ? [this.t(`card.mode_${p.mode}`)] : []),
      ...(p.look ? [this.t(`card.look_${p.look}`)] : []),
      ...(["energy", "heating", "heatmap"] as const).filter((k) => p[k]).map((k) => this.t(`card.layer_${k}`)),
    ];
    const name = p.name ?? named.join(" · ");
    const pick = () =>
      active
        ? this.choose(Object.fromEntries(sets.map((k) => [k, undefined])), level ? null : undefined)
        : this.choose(Object.fromEntries(sets.map((k) => [k, p[k]])), level);
    return [{ id: `own:${name}`, name, icon: p.icon, ...(p.name || !p.icon ? { text: name } : {}), active, pick, ...actions }];
  }

  /** Rooms, floor by floor from the top, or these in their order; a tap opens the room's panel. */
  private roomChoices(only?: string[], shows?: readonly RoomShow[], buttons?: readonly SmallButton[], without: string[] = []): Choice[] {
    const hass = this.hass;
    if (!hass || !this.house) return [];
    const show = showOf(shows, buttons);
    const has = (x: "heating" | "cover" | "light") => show.includes(x) || !!buttons?.includes(x);
    const levels = this.floorsOf(this.house);
    const level = (r: PlacedRoom) => levels.find((l) => l.id === r.levelId);
    const rooms = only
      ? only.flatMap((id) => this.rooms.find((r) => level(r) && isRoom({ id: r.levelId }, r.room, id))?.parts[0] ?? [])
      : [...levels].reverse().flatMap((l) => this.rooms.filter((r) => r.levelId === l.id && r === r.parts[0]));
    return [...new Set(rooms)].filter((r) => !without.some((id) => isRoom({ id: r.levelId }, r.room, id))).map((r) => {
      const name = this.roomName(r);
      const areas = this.areasOf(r.parts);
      const short = r.room.displayName;
      const lights = has("light") ? this.roomLights(r.key) : [];
      const blinds = has("cover") ? this.roomCovers(...r.parts).filter(this.movesWithBlinds) : [];
      const heat = has("heating") ? roomHeating(hass, areas) : null;
      const warm = show.includes("temperature") ? this.valuesOf(r, ["temperature"])[0]?.text : undefined;
      const icons = { heating: "mdi:fire", cooling: "mdi:snowflake", idle: "mdi:radiator", unavailable: "mdi:radiator-disabled" };
      return {
        id: `room:${r.key}`,
        name: short && !isIcon(short) ? short : name,
        text: short && !isIcon(short) ? short : name,
        parts: roomParts(show, lights.length > 0, blinds.length > 0),
        icon: short && isIcon(short) ? short : ((r.room.areaId && hass.areas?.[r.room.areaId]?.icon) || undefined),
        under: { name: this.levelName(r.levelId), active: r.parts.some((p) => p.levelId === this._level) },
        ...(heat || warm ? { state: { text: warm, ...(heat ? { icon: icons[heat], kind: heat, title: this.t(`card.heat_${heat}`) } : {}) } } : {}),
        ...(lights.length ? { lights: { entities: lights, room: r.key } } : {}),
        ...(blinds.length ? { blinds } : {}),
        ...(show.includes("alerts") ? { alerts: this.roomAlerts(r) } : {}),
        ...(heat && buttons?.includes("heating") ? { heat: { entities: areaEntities(hass, areas, "climate"), room: r.key } } : {}),
        pick: () => this.roomAct(r.key, "tap"),
        hold: () => this.roomAct(r.key, "hold"),
      };
    });
  }

  /** What an item of the `controls:` puts on the card. */
  private choicesOf(c: Control): Choice[] {
    const modes = modesOf(c, this.baseConfig.mode);
    const looks = looksOf(c);
    if (modes) return this.modeChoices(modes);
    if (looks) return this.lookChoices(looks);
    if (isFloors(c)) return this.floorChoices(c);
    if (isRooms(c)) return c === "rooms" ? this.roomChoices() : this.roomChoices(Array.isArray(c.rooms) ? c.rooms : undefined, c.show, buttonsOf(c), excluded(c));
    if (isEntity(c)) return this.shortcuts([c]);
    if (isPreset(c)) return this.presetChoices(c);
    return typeof c === "string" ? this.toolChoices(c as Tool) : [];
  }

  /** The tools as the `controls:` name them; one that has nothing to do here (no roof on a plan) isn't there. */
  private toolChoices(tool: Tool): Choice[] {
    const c = this.config;
    if (!this.house) return [];
    const button = (icon: string, name: string, pick: () => void, more: Partial<Choice> = {}): Choice => ({ id: tool, icon, name, pick, ...more });
    switch (tool) {
      case "time_travel":
        return this._replay ? [] : [button("mdi:history", this.t("card.time_travel"), () => this.openTimeTravel())];
      case "all_off":
        return this._replay ? [] : [button("mdi:power", this.t("card.all_off"), () => this.allOffNow())];
      case "menu":
        return this._replay ? [] : [button("mdi:tune-variant", this.t("card.menu"), () => this.openMenu())];
      case "walk":
        return [button("mdi:walk", this.t("card.walk"), () => void this.startWalk())];
      case "layers":
        return c.layers?.length ? [button("mdi:layers-outline", this.t("card.layers"), () => (this._layersOpen = !this._layersOpen), { active: this._layersOpen, toggle: true })] : [];
      case "roof":
        return this.hasRoofButton ? [button(this.view.roof ? "mdi:home-roof" : "mdi:home-outline", this.t("card.roof_toggle"), () => this.toggleRoof(), { active: !!this.view.roof, toggle: true })] : [];
      case "labels":
        return [button(this.labelsHidden ? "mdi:label-off-outline" : "mdi:label-outline", this.t("card.labels_toggle"), () => this.toggleLabels(), { active: !this.labelsHidden, toggle: true })];
      case "turn": {
        const turn = (id: string, icon: string, pick: () => void) => button(icon, this.t(`card.view_${id}` as StringKey), pick, { id: `turn:${id}`, stay: true });
        if (this._side) return [turn("left", "mdi:rotate-left", () => this.turnSide(-1)), turn("right", "mdi:rotate-right", () => this.turnSide(1))];
        if (!this.turnable) return [];
        return [
          turn("left", "mdi:rotate-left", () => this.turnView(-90)),
          turn("top", "mdi:arrow-collapse-down", () => this.turnView(null, 89)),
          turn("tilt", "mdi:angle-acute", () => this.turnView(null, 35)),
          turn("right", "mdi:rotate-right", () => this.turnView(90)),
          turn("save", "mdi:pin-outline", () => this.saveView()),
        ];
      }
    }
    return [];
  }

  /** What a room's label warns of: its alarm sensors and hints, and the readings it shows that are out of their range. */
  private roomAlerts(r: PlacedRoom): NonNullable<Choice["alerts"]> {
    const { alerts } = this.wholeSensors(r);
    return [
      ...alerts.map((a) => ({ icon: alertIcon(a), hard: hardAlerts([a]).length > 0, title: this.t(`card.alert_${a}` as StringKey) })),
      ...this.roomValues(r).flatMap((v) => (v.color && v.kind !== "signal" ? [{ color: v.color, title: v.text }] : [])),
    ];
  }

  /** Small, to read: whether these lights are on, or these blinds open. */
  private sign(kind: MenuKind, entities: string[] | undefined) {
    if (!entities) return nothing;
    const light = kind === "light";
    const n = entities.filter((e) => (light ? this.hass!.states[e]?.state === "on" : this.isOpen(e))).length;
    const icon = light ? (n ? "mdi:lightbulb" : "mdi:lightbulb-outline") : n ? "mdi:window-shutter-open" : "mdi:window-shutter";
    const says = `${this.t(`card.summary_type_${kind}`)}: ${n ? this.t(light ? "card.summary_count_on" : "card.summary_count_open", { count: n }) : this.t(light ? "card.summary_none_on" : "card.summary_none_open")}`;
    return html`<small class="sign ${n ? kind : ""}" title=${says}><ha-icon icon=${icon} role="img" aria-label=${says}></ha-icon></small>`;
  }

  private choiceButton(c: Choice, as: "button" | "line" = "button", parts = c.parts) {
    const listed = as === "line";
    const icon = c.icon ? html`<ha-icon icon=${c.icon}></ha-icon>` : nothing;
    const { state } = c;
    const small = (sign?: string, text?: string) =>
      state && (sign || text)
        ? html`<small class=${(sign && state.kind) ?? ""} title=${(sign && state.title) ?? nothing}>${sign ? html`<ha-icon icon=${sign} role="img" aria-label=${state.title ?? nothing}></ha-icon>` : nothing}${text ? html`<span class="text">${text}</span>` : nothing}</small>`
        : nothing;
    const alerts = c.alerts?.length
      ? html`<small class="alerts">${c.alerts.map((a) => (a.icon ? html`<ha-icon class=${a.hard ? "hard" : ""} icon=${a.icon} role="img" title=${a.title} aria-label=${a.title}></ha-icon>` : html`<i class="dot" role="img" title=${a.title} aria-label=${a.title} style="background:${a.color}"></i>`))}</small>`
      : nothing;
    const text = listed || c.text ? html`<span class="text">${listed ? c.name : c.text}</span>` : nothing;
    // (a list lines its icons and names up, whatever order the buttons have)
    const content =
      parts && !listed
        ? parts.map((x) => ({ icon, alerts, name: c.says ? html`<span class="says">${text}<small>${c.says}</small></span>` : text, heating: small(state?.icon), temperature: small(undefined, state?.text), cover: this.sign("cover", c.buttons && c.blinds), light: this.sign("light", c.buttons && c.lights?.entities) })[x])
        : html`${icon}${text}${alerts}${small(state?.icon, state?.text)}`;
    // (what stands on the other side of the lamp belongs to the room's button: a second one, for the pointer only)
    const aside = !!parts && !listed && !parts.includes("name");
    const section = c.id.startsWith("section:") ? c.id.slice(8) : undefined;
    const full = !listed && c.text !== c.name ? c.name : undefined;
    const hold = c.hold && (() => {
      if (listed && !c.stay) this.closeGroup(true);
      c.hold!();
    });
    return html`<button
      class="${section ? "section" : ""} ${c.small ? "small" : ""} ${c.active ? "active" : ""} ${c.hovered ? "hover" : ""}"
      data-control=${aside ? nothing : c.id}
      data-section=${section ?? nothing}
      title=${c.title ?? full ?? nothing}
      tabindex=${aside ? "-1" : nothing}
      aria-label=${aside ? c.name : (full ?? nothing)}
      aria-pressed=${c.toggle ? String(!!c.active) : nothing}
      aria-current=${!c.toggle && c.active ? "true" : nothing}
      ?disabled=${c.idle}
      @click=${() => {
        if (this.shortcutHeld) return;
        if (listed && !c.stay) this.closeGroup(true);
        // (a list leaves the floor shown as it is; a section ends with a second tap, as on its button)
        if (!listed || !c.active || c.toggle || section) c.pick();
      }}
      @contextmenu=${this.rightClick(hold)}
      @pointerdown=${() => this.pressDown(hold)}
      @pointerup=${() => clearTimeout(this.shortcutHold)}
      @pointerenter=${(e: PointerEvent) => e.pointerType === "mouse" && c.hover?.(true)}
      @pointerleave=${() => {
        clearTimeout(this.shortcutHold);
        c.hover?.(false);
      }}
    >
      ${content}
    </button>`;
  }

  /** What a long press on a button's blinds opens: a room's panel, whatever a tap on the room does. */
  private opens = (c: Choice) => (c.id.startsWith("room:") ? () => this.openPopup(c.id.slice(5)) : c.pick);

  /** The buttons on another one: those its item lists, else what a room's `show` has to switch, or a light. `wide`: on a tile. */
  private buttonsOn(c: Choice, wide: boolean) {
    const open = this.opens(c);
    return (c.buttons ?? c.parts ?? ["light"]).flatMap((b) => {
      if (b === "light") return c.lights ? this.lightsButton(c.name, c.lights, c.hold, wide) : [];
      if (b === "cover") return c.blinds ? this.blindsButton(c.name, c.blinds, open) : [];
      if (b === "heating") return c.heat ? this.heatButton(c.name, c.heat, c.state!) : [];
      if (typeof b !== "object" || !(isEntity(b) || isPreset(b))) return [];
      // (a light of its own is one here, too, unless a tap does something else)
      return this.choicesOf(b).map((x) => (x.lights && isEntity(b) && !b.tap_action ? this.lightsButton(x.name, x.lights, x.hold, wide) : this.choiceButton({ ...x, text: x.icon ? undefined : (x.text ?? x.name), parts: undefined, state: undefined, small: true })));
    });
  }

  /** A room's heating: what it is set to; a tap opens the thermostat, or the room where it has several. */
  private heatButton(name: string, { entities, room }: NonNullable<Choice["heat"]>, state: NonNullable<Choice["state"]>) {
    const to = entities.length === 1 ? this.hass!.states[entities[0]].attributes.temperature : undefined;
    const text = typeof to === "number" ? `${formatNumber(this.hass!.locale, to, Number.isInteger(to) ? 0 : 1)}°` : "";
    const label = `${name}: ${[state.title, text].filter(Boolean).join(", ")}`;
    return html`<button class="small ${state.kind}" title=${label} aria-label=${label} @click=${() => (entities.length === 1 ? this.moreInfo(entities[0]) : this.openPopup(room))}>
      <ha-icon icon=${state.icon!}></ha-icon>${text ? html`<span class="text">${text}</span>` : nothing}
    </button>`;
  }

  /** A tile: icon, name and what there is to read in one row, which is one button; below it those on it. */
  private tile(c: Choice) {
    const parts = c.parts ?? ["icon", "name"];
    const says = parts.includes("temperature") ? c.state?.text : c.says;
    const top = this.choiceButton({ ...c, text: c.text ?? c.name, title: c.title ?? c.name, says }, "button", (["icon", "name", "alerts", "heating", "cover", "light"] as const).filter((x) => parts.includes(x)));
    const below = this.buttonsOn(c, true);
    return below.length ? html`<div class="pair">${top}<div class="below-name">${below}</div></div>` : top;
  }

  private isOpen = (cover: string) => (coverOpen(this.hass!, cover, this.house?.invertedCovers?.includes(cover)) ?? 0) > 0;

  /** The blinds of a room: open, a tap closes them, else it opens them; a long press opens the room. */
  private blindsButton(name: string, blinds: string[], details: () => void) {
    const open = blinds.some((e) => this.isOpen(e));
    const label = this.t(open ? "card.blinds_close" : "card.blinds_open", { room: name });
    return html`<button
      class="blinds ${open ? "on" : ""}"
      title=${label}
      aria-label=${label}
      @pointerdown=${() => this.pressDown(details)}
      @pointerup=${() => clearTimeout(this.shortcutHold)}
      @pointerleave=${() => clearTimeout(this.shortcutHold)}
      @click=${() => this.shortcutHeld || this.moveAll(blinds, !open)}
    >
      <ha-icon icon=${open ? "mdi:window-shutter-open" : "mdi:window-shutter"}></ha-icon>
    </button>`;
  }

  /** The buttons of a group; a room's lights and blinds have one of their own, where its `show` has them. */
  private choiceButtons(choices: Choice[], group: ControlGroup): unknown[] {
    // those of which one is chosen: a bar
    const first = choices.findIndex((c, i) => c.oneOf && choices[i + 1]?.oneOf === c.oneOf && isJoined(group, c.oneOf));
    if (first >= 0) {
      const rest = choices.findIndex((c, i) => i > first && c.oneOf !== choices[first].oneOf);
      const end = rest < 0 ? choices.length : rest;
      return [...this.choiceButtons(choices.slice(0, first), group), html`<div class="joined">${choices.slice(first, end).map((c) => this.choiceButton(c))}</div>`, ...this.choiceButtons(choices.slice(end), group)];
    }
    return choices.map((c) => {
      if (isTiles(group)) return this.tile(c);
      if (c.buttons) {
        const on = this.buttonsOn(c, false);
        return on.length ? html`<div class="pair">${this.choiceButton(c)}${on}</div>` : this.choiceButton(c);
      }
      const { parts, lights, blinds } = c;
      if (!parts || (!lights && !blinds)) return this.choiceButton(c);
      const beside = (some: typeof parts) => (some.some((x) => x === "name" || (x === "alerts" && c.alerts?.length) || (x === "heating" && c.state?.icon) || (x === "temperature" && c.state?.text)) ? this.choiceButton(c, "button", some) : nothing);
      // what stands between the lamp and the blinds is one button
      const out: unknown[] = [];
      let from = 0;
      parts.forEach((x, i) => {
        if (x !== "light" && x !== "cover") return;
        out.push(beside(parts.slice(from, i)), x === "light" ? this.lightsButton(c.name, lights!) : this.blindsButton(c.name, blinds!, this.opens(c)));
        from = i + 1;
      });
      return html`<div class="pair">${out}${beside(parts.slice(from))}</div>`;
    });
  }

  /** Below the house: the rooms by floor where they are of several, floors beside each other where they fit. */
  private renderLines(choices: Choice[], group: ControlGroup) {
    const names = [...new Set(choices.map((c) => c.under?.name))];
    if (names.filter(Boolean).length < 2) return this.choiceButtons(choices, group);
    return html`<div class="lines">
      ${names.map((name) => {
        const here = choices.filter((c) => c.under?.name === name);
        const shown = here[0].under?.active ? "shown" : "";
        return html`<div class="floor"><span class="line-name ${shown}">${name ?? nothing}</span><div class="line ${shown}">${this.choiceButtons(here, group)}</div></div>`;
      })}
    </div>`;
  }

  /** A room's lights beside its name, or on a tile (`wide`) as a slider: a tap switches, a drag dims, a long press opens the room, or the light's details. */
  private lightsButton(name: string, { entities, room }: NonNullable<Choice["lights"]>, held?: () => void, wide = false) {
    const active = entities.some((e) => this.hass?.states[e]?.state === "on");
    const details = () => (room ? this.openPopup(room) : held?.());
    const label = room ? this.t(active ? "card.lights_off" : "card.lights_on", { room: name }) : name;
    const g = this.gesture;
    const bright = wide && (g?.dimming && g.entities.join() === entities.join() ? g.pct : this.brightnessOf(entities));
    // in the colour it glows, where it has one (never quite black or white)
    const rgb = wide && entities.some((e) => this.hass?.states[e]?.attributes.rgb_color) && lightsLook(this.hass!, entities)?.rgb;
    return html`<button
      class="lights ${active ? "on" : ""}"
      style=${wide ? `--bright:${bright}%${rgb ? `;color:color-mix(in srgb, rgb(${rgb.map(Math.round).join()}) 80%, var(--primary-text-color, #ddd))` : ""}` : nothing}
      title=${label}
      aria-label=${label}
      @pointerdown=${(e: PointerEvent) => this.lampDown(e, entities, details, wide)}
      @pointermove=${this.lampMove}
      @pointerup=${this.lampUp}
      @pointercancel=${this.lampUp}
      @contextmenu=${(e: Event) => {
        e.preventDefault();
        details();
      }}
      @click=${() => this.lampClick(() => this.switchBadge({ entities, active, room, name }))}
    >
      <ha-icon icon=${active ? "mdi:lightbulb" : "mdi:lightbulb-outline"}></ha-icon>
    </button>`;
  }

  /** The groups at a place that have something to show. */
  private groupsAt(position: Position) {
    const groups = this.config.controls ?? [];
    const usual = groups.find(usualFloors);
    return groups.flatMap((group, index) => {
      if (group === usual || positionOf(group) !== position) return [];
      const choices = (group.items ?? []).flatMap((x) => {
        const buttons = buttonsOf(x);
        return this.choicesOf(x).map((c) => (buttons ? { ...c, buttons } : c));
      });
      return choices.length ? [{ group, index, choices }] : [];
    });
  }

  /** The card's `controls:`, corner by corner (those below the house are in the strip there). */
  private renderGroups() {
    return CORNERS.map((corner) => {
      const here = this.groupsAt(corner);
      if (!here.length) return nothing;
      return html`<div data-corner=${corner} class="controls groups ${corner.replace("_", "-")} ${here.some((x) => x.index === this._openGroup) ? "open" : ""}">
        ${linesOf(here).map((line) => html`<div class="abreast ${line.some((x) => layoutOf(x.group) === "column") ? "columns" : ""}">${line.map((x) => this.renderGroup(x.group, x.index, x.choices, corner))}</div>`)}
      </div>`;
    });
  }

  private renderGroup(group: ControlGroup, index: number, choices: Choice[], position: Position) {
    const layout = layoutOf(group);
    const layers = group.items.includes("layers") ? this.renderLayers() : nothing;
    const floors = choices.map((c) => c.under?.name);
    const lined = position === "below" && layout !== "column";
    const longest = Math.max(...floors.map((f) => (lined ? floors.filter((x) => x === f) : floors).length));
    if (layout !== "dropdown") return html`<div class="group ${layout} ${isTiles(group) ? "tiles" : ""}" style=${layout === "grid" ? `--columns:${Math.max(1, columnsOf(group, longest))}` : nothing} role="group" data-group=${index}>${lined ? this.renderLines(choices, group) : this.choiceButtons(choices, group)}${layers}</div>`;
    // its button says what is shown now, else what the card calls it
    const now = choices.find((c) => c.active && !c.toggle);
    const own = group.name || group.icon;
    const face = now ?? { name: group.name ?? this.t("cardeditor.controls_corner"), text: group.name, icon: group.icon ?? (own ? undefined : "mdi:dots-horizontal") };
    const open = this._openGroup === index;
    return html`<div class="group dropdown" data-group=${index}>
      <button class="group-open" title=${face.name} aria-label=${face.name} aria-expanded=${open} @click=${() => (open ? this.closeGroup(false) : (this._openGroup = index))}>
        ${face.icon ? html`<ha-icon icon=${face.icon}></ha-icon>` : nothing}${face.text ? html`<span class="text">${face.text}</span>` : nothing}<ha-icon class="chevron" icon=${position.startsWith("top") ? "mdi:chevron-down" : "mdi:chevron-up"}></ha-icon>
      </button>
      ${open ? html`<div class="list">${choices.map((c) => this.choiceButton(c, "line"))}</div>` : layers}
    </div>`;
  }

  /** Closes the open list; `back`: the keyboard goes to its button. */
  private closeGroup(back: boolean) {
    const button = this.renderRoot.querySelector<HTMLElement>(`[data-group="${this._openGroup}"] .group-open`);
    this._openGroup = null;
    this.hoverLevel(null);
    if (back) button?.focus();
  }

  protected override render() {
    // (with `controls:`, the floors are here only if it leaves them in their usual place)
    const controls = this.config.controls;
    const floors = controls ? controls.find(usualFloors)?.items[0] : "floors";
    return html`
      <ha-card class="${floors ? "" : "no-row"} ${this.config.lamp_style === "circle" ? "" : "bare-lamps"} ${this._night ? "night-dim" : ""}" style=${this._night ? `--night-brightness:${Math.min(1, Math.max(0.1, this.config.night_brightness ?? 0.4))}` : ""}>
        ${this.config.clock && this._clock ? html`<div class="clock" role="timer">${this._clock}</div>` : nothing}
        ${this.renderWeather()}
        ${this.renderFloors(floors)}
        <div class="wrap" ?inert=${!!this._popup}>
          ${this.renderOverlays("behind")}
          ${this._side ? this.renderSide(this._side) : nothing}
          <canvas
            class="${this.interactive ? "interactive" : ""} ${this.plan || this.swipesSections ? "swipe" : ""}"
            @click=${this.onCanvasClick}
            @dblclick=${this.onDoubleClick}
            @contextmenu=${this.onContextMenu}
            @pointerdown=${this.onPointerDown}
            @pointermove=${this.onPointerMove}
            @pointerup=${this.onPointerUp}
            @pointercancel=${this.onPointerUp}
            @pointerleave=${(e: PointerEvent) => {
              // onto a room's label over the house: still over the house (the hover stays)
              const onto = e.relatedTarget as Element | null;
              if (this.pointers.size === 0 && !onto?.closest?.(".label")) this.hoverLevel(null);
              this._tip = null;
            }}
            @wheel=${this.onWheel}
          ></canvas>
          ${this._readout ? html`<div class="readout">${this._readout}</div>` : nothing}
          ${this.powerOut ? html`<div class="outage" role="alert"><ha-icon icon="mdi:power-plug-off"></ha-icon>${this.t("card.power_outage")}</div>` : nothing}
          ${this.config.warnings && !this._event ? this.renderWarnings() : nothing}
          ${this._event || this._only
            ? html`<div class="event" role="status">
                <ha-icon icon=${this._event ? "mdi:bell-ring-outline" : "mdi:image-filter-center-focus"}></ha-icon>${this._event ?? this.onlyName}
                ${this._only ? html`<button data-leave-only aria-label=${this.t("card.whole_house")} title=${this.t("card.whole_house")} @click=${() => this.leaveOnly()}><ha-icon icon="mdi:close"></ha-icon></button>` : nothing}
              </div>`
            : nothing}
          ${this.renderOverlays("front")}
          ${this.renderSummaries(true)}
          ${this.renderSearch()}
          ${this.renderShortcuts()}
          ${this.renderTimeTravel()}
          ${this.renderWalk()}
          ${this.renderControls()}
          ${(this.labelsHidden ? this._labels.filter((l) => l.alerts.length) : this._labels).map(
            (l) => html`<div class="label ${this._hover !== null && l.levelIndex > this._hover ? "faded" : ""} ${hardAlerts(l.alerts).length ? "alert" : l.alerts.length ? "note" : ""}" style="left:${l.x}px;top:${l.y}px">
              ${l.hasLights
                ? html`<button
                    class="lamp ${l.on ? "on" : ""}"
                    aria-label=${this.t(l.on ? "card.lights_off" : "card.lights_on", { room: l.name })}
                    title=${this.t("card.lamp_hint")}
                    @pointerdown=${(e: PointerEvent) => this.lampDown(e, this.roomLights(l.key), () => this.openPopup(l.key))}
                    @contextmenu=${(e: Event) => {
                      // a right click is a long press
                      e.preventDefault();
                      this.openPopup(l.key);
                    }}
                    @pointermove=${this.lampMove}
                    @pointerup=${this.lampUp}
                    @pointercancel=${this.lampUp}
                    @click=${() => this.lampClick(() => this.toggleLights(l))}
                  >
                    <ha-icon icon=${l.on ? "mdi:lightbulb-on" : "mdi:lightbulb-outline"}></ha-icon>
                  </button>`
                : nothing}
              ${l.title === null && !hasReadings(l) ? nothing : html`<button class="name" aria-label=${l.title === l.name ? nothing : l.name}
                @click=${() => this.shortcutHeld || this.roomAct(l.key, "tap")}
                @contextmenu=${this.rightClick(() => this.roomAct(l.key, "hold"))}
                @pointerdown=${() => this.pressDown(() => this.roomAct(l.key, "hold"))}
                @pointerup=${() => clearTimeout(this.shortcutHold)}
                @pointerleave=${() => clearTimeout(this.shortcutHold)}>
                ${l.title === null ? nothing : html`<span class="name">${nameOrIcon(l.title)}</span>`}
                ${hasReadings(l)
                  ? html`<span class="temp"
                      >${l.alerts.map((a) => html`<ha-icon class="alert-icon" icon=${alertIcon(a)} title=${this.t(`card.alert_${a}` as StringKey)}></ha-icon>`)}${l.presence
                        ? html`<ha-icon class="presence" icon="mdi:motion-sensor" title=${this.t("card.presence")}></ha-icon>`
                        : nothing}${[...l.values.map((v) => html`<span class="value">${v.color ? html`<i class="dot" style="background:${v.color}"></i>` : nothing}${v.icon ? html`<ha-icon class="value-icon" icon=${v.icon}></ha-icon>` : nothing}${v.text}</span>`), ...(l.lux ? [html`<span class="value">${l.lux}</span>`] : [])].map((v, i) => (i ? html` · ${v}` : v))}</span
                    >`
                  : nothing}
              </button>`}
            </div>`,
          )}
          ${this._robotLabels.map(
            (r) => html`<button class="robot-label" style="left:${r.x}px;top:${r.y}px;--robot:${r.color}" title=${`${r.name}: ${r.text}`} aria-label=${`${r.name}: ${r.text}`}
              @click=${() => this.moreInfo(r.entity)}>
              <ha-icon icon=${r.icon}></ha-icon>${r.battery !== null ? html`<span class="value">${Math.round(r.battery)} %</span>` : nothing}
            </button>`,
          )}
          ${this._people.map(
            (p) => html`<button class="person" style="left:${p.x}px;top:${p.y}px;--person:${p.color}" title=${p.name} @click=${() => this.moreInfo(p.key)}>
              ${p.picture ? html`<img src=${p.picture} alt="" />` : p.pet ? html`<ha-icon icon="mdi:paw"></ha-icon>` : html`<span>${p.name.slice(0, 1)}</span>`}
            </button>`,
          )}
          ${this._sunTimes.map((t) => html`<div class="sun-time" style="left:${t.x}px;top:${t.y}px">${t.text}</div>`)}
          ${this._badges.map(
            (b) => html`<button class="piece-badge ${b.urgent ? "urgent" : ""} ${b.signal ? "signal-mark" : b.open ? "todo-badge" : ""}" style="left:${b.x}px;top:${b.y}px" title=${b.title ?? b.text} aria-label=${b.title ?? b.text} @click=${() => (b.open ? b.open() : this.moreInfo(b.entity))}>
              <ha-icon icon=${b.icon}></ha-icon><span>${b.text}</span>
            </button>`,
          )}
          ${this._ruleMarks.map(
            (m) => html`${m.ring ? html`<div class="rule-ring" style="left:${m.x}px;top:${m.y}px;--ring:${m.ring}"></div>` : nothing}
              ${m.icon || m.text
                ? html`<button class="piece-badge rule-mark" data-rule=${m.key} style="left:${m.x}px;top:${m.y}px" title=${m.text} @click=${() => this.moreInfo(m.entity)}>
                    ${m.icon ? html`<ha-icon icon=${m.icon}></ha-icon>` : nothing}${m.text ? html`<span>${m.text}</span>` : nothing}
                  </button>`
                : nothing}`,
          )}
          ${this._openingBadges.map(
            (b) => html`<button class="piece-badge opening-badge ${b.urgent ? "urgent" : ""} ${b.lock ? "lock" : ""}" data-badge=${b.key} style="left:${b.x}px;top:${b.y}px" title=${b.text} aria-label=${b.text}
              @click=${() => (b.lock ? this.useLock(b.entity) : this.moreInfo(b.entity))}
              @contextmenu=${(e: Event) => {
                e.preventDefault();
                // a lock: its door's controls, opening the door where it can
                if (b.lock) this.hold(b.entity);
                else this.moreInfo(b.entity);
              }}>
              <ha-icon icon=${b.icon}></ha-icon>${b.lock ? nothing : html`<span>${b.text}</span>`}
            </button>`,
          )}
          ${this._dockAlerts.map(
            (a) => html`<button class="dock-alert" style="left:${a.x}px;top:${a.y}px" title=${a.items.join("\n")} aria-label=${this.t("card.robot_needs", { items: a.items.join(", ") })} @click=${() => this.moreInfo(a.entity)}>
              <ha-icon icon="mdi:alert"></ha-icon>
            </button>`,
          )}
          ${this._energyLabels.some((e) => e.place !== "above")
            ? html`<svg class="leaders">
                ${this._energyLabels.map(
                  (e) => svg`<line x1=${e.x} y1=${e.y} x2=${e.mx} y2=${e.my} style="stroke:${ENERGY_COLORS[e.kind] ?? ENERGY_COLORS.device}"></line>
                    <circle cx=${e.mx} cy=${e.my} r="3" style="fill:${ENERGY_COLORS[e.kind] ?? ENERGY_COLORS.device}"></circle>`,
                )}
              </svg>`
            : nothing}
          ${this._energyLabels.map(
            (e) => html`<div class="energy-label ${e.kind} ${e.place}" style="left:${e.x}px;top:${e.y}px;--energy:${ENERGY_COLORS[e.kind] ?? ENERGY_COLORS.device}">
              <ha-icon icon=${e.icon}></ha-icon>
              <span class="name">${e.name}</span>
              <span class="value">${e.text}</span>
            </div>`,
          )}
          ${this._lampButtons.map(
            (b) => html`<button
              class="lamp single ${b.on ? "on" : ""}"
              style="left:${b.x}px;top:${b.y}px"
              title=${b.name}
              aria-description=${this.t("card.lamp_hint")}
              aria-label=${this.t(b.on ? "card.light_off" : "card.light_on", { light: b.name })}
              @pointerdown=${(e: PointerEvent) => this.lampDown(e, b.entities, () => this.hold(b.entity))}
              @contextmenu=${(e: Event) => {
                e.preventDefault();
                this.hold(b.entity);
              }}
              @pointermove=${this.lampMove}
              @pointerup=${this.lampUp}
              @pointercancel=${this.lampUp}
              @click=${() => this.lampClick(() => this.ownAction(b.entity, "tap") || this.toggleLamp(b))}
            >
              <ha-icon icon=${b.on ? "mdi:lightbulb-on" : "mdi:lightbulb-outline"}></ha-icon>
            </button>`,
          )}
          ${this._dim ? html`<div class="dim" style="left:${this._dim.x}px;top:${this._dim.y}px"><div class="bar" style="height:${this._dim.pct}%"></div><span>${this._dim.pct} %</span></div>` : nothing}
          ${this._popup?.menu
            ? nothing
            : this._undo
            ? html`<div class="toast undo" role="status">${this._undo.text}<button @click=${() => this.undoNow()}>${this.t("card.undo")}</button></div>`
            : this._note
              ? html`<div class="toast" role="status">${this._note}</div>`
              : nothing}
          ${this._tip ? html`<div class="tip" style="left:${this._tip.x + 14}px;top:${this._tip.y + 18}px">${this._tip.text}${this._tip.sub ? html`<small>${this._tip.sub}</small>` : nothing}</div>` : nothing}
          ${this._loading ? html`<div class="overlay">${this.t("card.loading")}</div>` : nothing}
          ${this._error ? html`<div class="overlay error">${this._error}</div>` : nothing}
          ${this._noHouse && !this._error
            ? html`<div class="overlay empty">
                <p>${this.t("card.no_house", { house: this.config.house ?? "" })}</p>
                <p>${this.t("card.no_house_hint")}</p>
                <button
                  @click=${() => {
                    // Home Assistant's own way to change page
                    history.pushState(null, "", "/homeslice");
                    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
                  }}
                >${this.t("card.open_editor")}</button>
              </div>`
            : nothing}
        </div>
        ${this._popup ? this.renderPopup(this._popup) : nothing}
        ${this._issues.length
          ? html`<details class="issues">
              <summary>${this.t("card.issues", { count: this._issues.length })}</summary>
              <ul>
                ${this._issues.map(
                  (i) =>
                    html`<li class=${i.severity}>
                      <b>${this.t(i.severity === "error" ? "card.issue_error" : "card.issue_warning")}</b>
                      <code>${i.path}</code> ${i.message}
                    </li>`,
                )}
              </ul>
            </details>`
          : nothing}
        ${this.renderSummaries(false)}
      </ha-card>
    `;
  }

  // On phones the popup is a bottom sheet: swipe it down by its top to close it.
  private sheetStart: number | null = null;

  private get sheet() {
    return this.renderRoot.querySelector(".popup") as HTMLElement | null;
  }

  private onSheetDown(e: PointerEvent) {
    if (!window.matchMedia("(max-width: 600px)").matches || (e.target as Element).closest("button")) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    this.sheetStart = e.clientY;
  }

  private onSheetMove(e: PointerEvent) {
    const sheet = this.sheet;
    if (this.sheetStart === null || !sheet) return;
    const dy = Math.max(0, e.clientY - this.sheetStart);
    sheet.style.transition = "none";
    sheet.style.transform = `translateY(${dy}px)`;
  }

  private onSheetUp(e: PointerEvent) {
    const sheet = this.sheet;
    if (this.sheetStart === null || !sheet) return;
    const dy = e.clientY - this.sheetStart;
    this.sheetStart = null;
    sheet.style.transition = "";
    if (dy > 90) this.closePopup();
    else sheet.style.transform = "";
  }

  /** A TV's or speaker's panel: what plays, play/pause, volume, its sources; the full details are one tap away. */
  private renderMedia(entity: string) {
    const st = this.hass?.states[entity];
    if (!st) return html`<p class="empty">${this.t("popup.empty")}</p>`;
    const a = st.attributes;
    const features = Number(a.supported_features ?? 0);
    const has = (bit: number) => (features & bit) !== 0;
    const call = (service: string, data: Record<string, unknown> = {}) => void this.hass!.callService("media_player", service, data, { entity_id: entity });
    const off = st.state === "off" || st.state === "standby" || st.state === "unavailable";
    const playing = st.state === "playing";
    const title = a.media_title as string | undefined;
    const artist = (a.media_artist ?? a.media_series_title ?? a.app_name) as string | undefined;
    const sources = (a.source_list as string[] | undefined) ?? [];
    const volume = typeof a.volume_level === "number" ? Math.round((a.volume_level as number) * 100) : null;
    const button = (icon: string, label: string, service: string, cls = "") =>
      html`<button class="media-button ${cls}" title=${label} aria-label=${label} @click=${() => call(service)}><ha-icon icon=${icon}></ha-icon></button>`;
    return html`<div class="media">
      <div class="now">
        ${a.entity_picture && !off ? html`<img class="art" src=${a.entity_picture as string} alt="" />` : html`<div class="art blank"><ha-icon icon=${entity.includes("speaker") ? "mdi:speaker" : "mdi:television"}></ha-icon></div>`}
        <div class="what">
          <strong>${off ? this.t("media.off") : (title ?? this.t(`media.${playing ? "playing" : st.state === "paused" ? "paused" : "idle"}` as StringKey))}</strong>
          ${!off && artist ? html`<span>${artist}</span>` : nothing}
        </div>
      </div>
      <div class="controls">
        ${has(256) || has(128) ? button("mdi:power", this.t(off ? "media.turn_on" : "media.turn_off"), off ? "turn_on" : "turn_off", off ? "" : "on") : nothing}
        ${!off && has(16) ? button("mdi:skip-previous", this.t("media.previous"), "media_previous_track") : nothing}
        ${!off && (has(1) || has(16384)) ? button(playing ? "mdi:pause" : "mdi:play", this.t(playing ? "media.pause" : "media.play"), "media_play_pause", "big") : nothing}
        ${!off && has(32) ? button("mdi:skip-next", this.t("media.next"), "media_next_track") : nothing}
      </div>
      ${!off && has(4) && volume !== null
        ? html`<label class="volume">
            ${has(8)
              ? html`<button class="media-button" aria-label=${this.t("media.mute")} @click=${() => call("volume_mute", { is_volume_muted: !a.is_volume_muted })}>
                  <ha-icon icon=${a.is_volume_muted ? "mdi:volume-off" : "mdi:volume-high"}></ha-icon>
                </button>`
              : html`<ha-icon icon="mdi:volume-high"></ha-icon>`}
            <input type="range" min="0" max="100" .value=${String(volume)} aria-label=${this.t("media.volume")}
              @change=${(e: Event) => call("volume_set", { volume_level: Number((e.target as HTMLInputElement).value) / 100 })} />
            <span>${volume} %</span>
          </label>`
        : nothing}
      ${!off && has(2048) && sources.length
        ? html`<div class="sources">
            ${sources.map((src) => html`<button class=${src === a.source ? "on" : ""} @click=${() => call("select_source", { source: src })}>${src}</button>`)}
          </div>`
        : nothing}
      <button class="details" @click=${() => {
        this.closePopup();
        this.moreInfo(entity);
      }}>${this.t(has(131072) ? "media.browse" : "media.details")}</button>
    </div>`;
  }

  private renderPopup(p: Popup) {
    const room = this.rooms.find((r) => r.key === p.key);
    const temperature = room && this.hass && p.layout?.temperature !== false ? this.valuesOf(room, ["temperature"])[0]?.text : undefined;
    // beside its editor: on the card, as wide as it will be, made smaller
    const wide = Math.min(p.layout?.width ?? 1100, window.innerWidth - 48);
    const zoom = this.previewed !== null && window.innerWidth > 600 ? Math.min(1, (this.clientWidth - 24) / wide) : 1;
    return html`<div class="backdrop ${this.previewed !== null ? "previewed" : ""}" @click=${() => this.closePopup()}>
      <span class="turn-back" tabindex="0" @focus=${this.focusPopup}></span>
      <div class="popup ${p.menu || p.signal ? "with-menu" : ""} ${p.menu ? "more-cards" : (["", "one-card"][p.sections.flatMap((s) => s.cards).length] ?? "more-cards")}" style=${[popupStyle(p.layout), zoom < 1 ? `zoom:${zoom.toFixed(3)}` : ""].filter(Boolean).join(";") || nothing} role="dialog" aria-modal="true" aria-label=${p.name} tabindex="-1" @click=${(e: Event) => e.stopPropagation()}>
        <div
          class="grabber"
          @pointerdown=${this.onSheetDown}
          @pointermove=${this.onSheetMove}
          @pointerup=${this.onSheetUp}
          @pointercancel=${this.onSheetUp}
        ></div>
        <header @pointerdown=${this.onSheetDown} @pointermove=${this.onSheetMove} @pointerup=${this.onSheetUp} @pointercancel=${this.onSheetUp}>
          <div>
            <h2>${p.name}</h2>
            ${temperature ? html`<span class="temp">${temperature}</span>` : nothing}
          </div>
          <button class="close" aria-label=${this.t("popup.close")} @click=${() => this.closePopup()}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </header>
        ${p.menu ? this.renderMenu(p.menu) : nothing}
        ${p.areas && this.config.heatmap === "signal" ? this.renderRoomSignals(p.areas) : nothing}
        ${p.signal
          ? this.renderSignalPopup()
          : p.todo
          ? html`<div class="house-book">${this.renderTodo(this._attention.get(p.todo) ?? [])}</div>`
          : p.info
          ? html`${p.info.back
                ? html`<button class="back" @click=${() => this.openPopup(p.info!.back!)}><ha-icon icon="mdi:arrow-left"></ha-icon>${this.t("card.info_back")}</button>`
                : nothing}
              ${this.renderInfo(p.info.info, p.info.entity)}`
          : p.media
          ? this.renderMedia(p.media)
          : !p.sections.length && (p.about || this.itemsInRoom(p.key).length)
          ? html`${this.itemsInRoom(p.key).length ? html`<div class="house-book">${this.renderTodo(this.itemsInRoom(p.key))}</div>` : nothing}${p.about ? this.renderAbout(p) : nothing}`
          : p.sections.length
          ? html`${this.itemsInRoom(p.key).length ? html`<div class="house-book">${this.renderTodo(this.itemsInRoom(p.key))}</div>` : nothing}${p.about ? this.renderAbout(p) : nothing}<div class=${p.menu ? "menu-body menu-rooms" : ""}>${p.sections.map(
              (s) => html`<section>
                ${s.title ? html`<h3>${s.title}</h3>` : nothing}
                <div class="cards"></div>
              </section>`,
            )}</div>`
          : html`<p class="empty">${this.t(p.menu ? "card.menu_empty" : "popup.empty")}</p>`}
        <span tabindex="0" @focus=${this.focusPopup}></span>
      </div>
    </div>`;
  }

  static override styles = css`
    :host {
      container: homeslice / inline-size;
      display: block;
    }
    ${unsafeCSS(markdownCss)}
    /* the house book in a panel: notes (a live one stands out), facts, tasks, links */
    .house-book {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 0 16px 16px;
    }
    .house-book section h3 {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 0 6px;
      font-size: 14px;
      font-weight: 500;
      color: var(--secondary-text-color, #9b9b9b);
      --mdc-icon-size: 18px;
    }
    .house-book .book-note.live {
      padding: 10px 12px;
      border-radius: 12px;
      border: 1px solid var(--error-color, #db4437);
      background: color-mix(in srgb, var(--error-color, #db4437) 12%, transparent);
    }
    .house-book .book-note.live h3 {
      color: var(--error-color, #db4437);
    }
    .house-book .private {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      font-size: 12px;
      color: var(--secondary-text-color, #9b9b9b);
      --mdc-icon-size: 16px;
    }
    .house-book .info-entity {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .house-book button,
    .popup button.back,
    .described-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font: inherit;
      font-size: 14px;
      padding: 6px 12px;
      border-radius: 18px;
      border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
      background: transparent;
      color: var(--primary-text-color);
      cursor: pointer;
      --mdc-icon-size: 18px;
    }
    .popup button.back {
      margin: 0 16px 8px;
    }
    /* search: a button in the top right, opening a field with what it finds */
    .search-open {
      position: absolute;
      right: 12px;
      z-index: 2;
      width: 36px;
      height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 18px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      cursor: pointer;
      --mdc-icon-size: 20px;
    }
    .search {
      position: absolute;
      right: 12px;
      z-index: 4;
      width: min(380px, calc(100% - 24px));
      border-radius: 12px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, #1c1c1c);
      color: var(--primary-text-color, #ddd);
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
      overflow: hidden;
    }
    .search-field {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 4px 4px 12px;
      --mdc-icon-size: 20px;
    }
    .search-field input {
      flex: 1;
      min-width: 0;
      height: 36px;
      font: inherit;
      font-size: 15px;
      border: none;
      outline: none;
      background: transparent;
      color: inherit;
    }
    .search-close {
      width: 32px;
      height: 32px;
      border: none;
      border-radius: 16px;
      background: transparent;
      color: inherit;
      cursor: pointer;
      --mdc-icon-size: 18px;
    }
    .search-results {
      list-style: none;
      margin: 0;
      padding: 4px;
      border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12));
      max-height: 320px;
      overflow-y: auto;
    }
    .search-results button {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      width: 100%;
      padding: 8px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
      --mdc-icon-size: 18px;
    }
    .search-results button.active,
    .search-results button:hover {
      background: rgba(127, 127, 127, 0.16);
    }
    .search-results ha-icon {
      color: var(--secondary-text-color, #9b9b9b);
      margin-top: 1px;
    }
    .found {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .found-name {
      font-size: 14px;
    }
    .found-where,
    .found-snippet {
      font-size: 12px;
      color: var(--secondary-text-color, #9b9b9b);
      overflow-wrap: anywhere;
    }
    .search-none {
      margin: 0;
      padding: 10px 12px 12px;
      font-size: 13px;
      color: var(--secondary-text-color, #9b9b9b);
      border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12));
    }
    .house-book .photos {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      scrollbar-width: thin;
    }
    .house-book .photos img {
      display: block;
      height: 140px;
      max-width: 260px;
      object-fit: cover;
      border-radius: 10px;
    }
    .todo-items {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .todo-items .task-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .todo-items .task-head > span {
      display: inline-flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 6px;
      --mdc-icon-size: 16px;
    }
    .todo-items .when {
      color: var(--secondary-text-color, #9b9b9b);
      font-size: 13px;
    }
    .todo-items li.pressing strong,
    .todo-items li.pressing .when {
      color: var(--error-color, #db4437);
    }
    .house-book button.todo-done {
      padding: 4px 10px;
      font-size: 13px;
      flex: none;
    }
    .facts {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 4px 12px;
      margin: 0;
    }
    .facts dt {
      color: var(--secondary-text-color, #9b9b9b);
    }
    .facts dd {
      margin: 0;
    }
    .tasks,
    .links {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .tasks .when {
      color: var(--secondary-text-color, #9b9b9b);
      font-size: 13px;
    }
    .links a {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--primary-color, #03a9f4);
      --mdc-icon-size: 16px;
    }
    .popup section.about .house-book {
      padding-bottom: 4px;
    }
    .popup section.in-room {
      padding: 0 16px 8px;
    }
    .described {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    /* a view of one card (panel) takes the corners and borders off every card in it: those on this one, in its panels and its
       tiles have them again, as in Home Assistant's own stacks */
    :host {
      --homeslice-card-radius: var(--restore-card-border-radius, var(--ha-card-border-radius, 12px));
      --homeslice-card-border: var(--restore-card-border-width, var(--ha-card-border-width, 1px));
      --homeslice-card-shadow: var(--restore-card-box-shadow, var(--ha-card-box-shadow, none));
    }
    ha-card > *,
    .backdrop {
      --ha-card-border-radius: var(--homeslice-card-radius);
      --ha-card-border-width: var(--homeslice-card-border);
      --ha-card-box-shadow: var(--homeslice-card-shadow);
    }
    /* one card is all of the popup: it needs no edge (several do) */
    .popup.one-card .cards {
      --ha-card-border-width: 0;
      --ha-card-box-shadow: none;
    }
    ha-card {
      overflow: hidden;
      background: none;
      box-shadow: none;
      border: none;
    }
    /* a long press is a gesture here, not a way to select a button's text */
    button {
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }
    .wrap {
      position: relative;
      width: 100%;
      min-height: 200px;
      /* its own stacking context: cards behind the house stay inside the card */
      isolation: isolate;
    }
    .card-overlay {
      position: absolute;
      z-index: 2;
    }
    .card-overlay.behind {
      /* under the house: the canvas is see-through where nothing is drawn */
      z-index: -1;
      pointer-events: none;
    }
    .card-overlay.hidden {
      display: none;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      cursor: pointer;
    }
    canvas.still {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    canvas.interactive {
      /* drags turn the house instead of scrolling the page */
      touch-action: none;
    }
    canvas.swipe:not(.interactive) {
      /* sideways swipes change floors; the page still scrolls up and down */
      touch-action: pan-y;
    }
    .warnings {
      position: absolute;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
      max-width: min(70%, 640px);
      z-index: 2;
    }
    .warnings.below {
      top: 56px;
    }
    .warnings button {
      display: flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      padding: 4px 10px;
      border-radius: 14px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(20, 24, 28, 0.85);
      color: #fff;
      font-size: 12px;
      cursor: pointer;
      --mdc-icon-size: 16px;
    }
    .warnings button.urgent {
      background: rgba(200, 40, 30, 0.92);
    }
    .warnings button span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .warnings .more {
      align-self: center;
      font-size: 12px;
      color: var(--secondary-text-color, #aaa);
    }
    .event {
      position: absolute;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 8px;
      align-items: center;
      padding: 8px 14px;
      border-radius: 14px;
      background: var(--card-background-color, rgba(20, 24, 28, 0.9));
      border: 1px solid var(--primary-color, #03a9f4);
      color: var(--primary-text-color, #fff);
      font-weight: 600;
      pointer-events: none;
      --mdc-icon-size: 20px;
    }
    .event button {
      pointer-events: auto;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      margin: -4px -8px -4px 0;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: inherit;
      cursor: pointer;
    }
    .event button:hover {
      background: color-mix(in srgb, currentColor 14%, transparent);
    }
    /* the controls: in a corner, the camera's buttons nearest the edge */
    .controls {
      position: absolute;
      z-index: 2;
      display: flex;
      gap: 8px;
    }
    .controls.top-left,
    .controls.bottom-left {
      left: 12px;
      align-items: flex-start;
    }
    .controls.top-right,
    .controls.bottom-right {
      right: 12px;
      align-items: flex-end;
    }
    .controls.horizontal {
      flex-direction: column;
    }
    .controls.horizontal.top-left,
    .controls.horizontal.top-right {
      flex-direction: column-reverse;
    }
    .controls.vertical {
      flex-direction: row;
    }
    .controls.vertical.top-left,
    .controls.vertical.bottom-left {
      flex-direction: row-reverse;
    }
    .controls.vertical.bottom-left,
    .controls.vertical.bottom-right {
      align-items: flex-end;
    }
    .controls.vertical.top-left,
    .controls.vertical.top-right {
      align-items: flex-start;
    }
    .controls .tools,
    .views {
      display: flex;
      gap: 4px;
    }
    .controls .tools:empty {
      display: none;
    }
    .controls.vertical .tools,
    .controls.vertical .views {
      flex-direction: column;
    }
    /* the card's \`controls:\`: groups in a corner, the first nearest to it, beside each other where they fit */
    .groups {
      flex-direction: column;
      max-width: calc(100% - 24px);
      pointer-events: none;
    }
    .groups:is(.bottom-left, .bottom-right) {
      flex-direction: column-reverse;
    }
    .abreast {
      display: flex;
      flex-flow: row wrap;
      align-items: flex-start;
      gap: 8px;
      max-width: 100%;
    }
    .groups:is(.top-right, .bottom-right) .abreast {
      flex-direction: row-reverse;
    }
    .groups:is(.bottom-left, .bottom-right) .abreast {
      flex-wrap: wrap-reverse;
    }
    .groups.top-left .abreast.columns,
    .groups.top-right .abreast.columns {
      flex-wrap: nowrap;
    }
    .groups:is(.bottom-left, .bottom-right) .abreast.columns {
      flex-wrap: nowrap;
      align-items: flex-end;
    }
    /* (over the controls of the other corners) */
    .groups.open {
      z-index: 4;
    }
    .group {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      pointer-events: auto;
    }
    .group.column {
      flex-flow: column;
    }
    .groups:is(.top-right, .bottom-right) .group.row {
      justify-content: flex-end;
    }
    .group button {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-width: 40px;
      min-height: 40px;
      padding: 0 12px;
      border-radius: 12px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      font: inherit;
      font-size: 14px;
      white-space: nowrap;
      cursor: pointer;
      touch-action: manipulation;
      --mdc-icon-size: 20px;
    }
    .group button[aria-label] {
      padding: 0 9px;
    }
    .group button.active {
      border-color: var(--primary-color);
      box-shadow: inset 0 0 0 1px var(--primary-color);
    }
    .group button.hover {
      border-color: var(--primary-color);
    }
    /* one of these is chosen: a bar */
    .joined {
      display: flex;
      flex-wrap: wrap;
      box-sizing: border-box;
      border-radius: 12px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      overflow: hidden;
    }
    .group.column .joined {
      flex-flow: column;
    }
    .group .joined button {
      min-height: 38px;
      border: none;
      border-radius: 0;
      background: none;
      box-shadow: none;
      outline-offset: -2px;
    }
    .group .joined button.active {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 30%, transparent);
    }
    .group .joined button.hover:not(.active) {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
    }
    .group .chevron {
      margin-inline-start: auto;
      transition: transform 0.15s;
    }
    .group [aria-expanded="true"] .chevron {
      transform: rotate(180deg);
    }
    .group .list {
      position: absolute;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      min-width: 100%;
      width: max-content;
      max-height: var(--room, 60vh);
      overflow-y: auto;
      padding: 4px;
      border-radius: 12px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.95));
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
    }
    .groups:is(.top-left, .top-right) .list {
      top: calc(100% + 6px);
    }
    .groups:is(.bottom-left, .bottom-right, .below) .list {
      bottom: calc(100% + 6px);
    }
    .groups.below {
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: none;
    }
    .groups.below .group {
      justify-content: center;
    }
    .groups.below .layers {
      bottom: calc(100% + 6px);
    }
    /* below the house they look like the badges there */
    .groups.below .group {
      gap: 8px;
    }
    .groups.below .group > button,
    .groups.below .line > button,
    .groups.below .joined,
    .groups.below .pair {
      min-height: 0;
      height: var(--ha-badge-size, 36px);
      border-radius: var(--ha-badge-border-radius, calc(var(--ha-badge-size, 36px) / 2));
      background: var(--ha-card-background, var(--card-background-color, #1c1c1c));
    }
    .groups.below .joined button {
      min-height: 100%;
    }
    .groups.below button {
      font-size: 12px;
      font-weight: 500;
      gap: 6px;
      --mdc-icon-size: 18px;
    }
    /* by floor, its name in front; short floors share a line */
    .lines {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px 28px;
    }
    .floor {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .line-name {
      flex: none;
      font-size: 12px;
      color: var(--secondary-text-color, #9b9b9b);
    }
    .line-name.shown {
      font-weight: 500;
      color: var(--primary-color, #03a9f4);
    }
    .line.shown > :is(.pair, button) {
      border-color: color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent);
    }
    @container homeslice (max-width: 600px) {
      .lines {
        flex-flow: column;
        gap: 10px;
      }
      .floor {
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
      }
      .line {
        gap: 6px;
      }
      /* (two beside each other) */
      .groups.below :is(.group.tiles, .tiles :is(.lines, .floor, .line)) {
        width: 100%;
      }
      .groups.below :is(.group.tiles:not(.grid), .tiles:not(.grid) .line) > :is(button, .pair):nth-child(n) {
        box-sizing: border-box;
        width: calc(50% - 4px);
      }
    }
    /* a room: the lamp switches, the name opens */
    .pair {
      display: flex;
      box-sizing: border-box;
      border-radius: 12px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      overflow: hidden;
    }
    .group .pair button {
      min-width: 0;
      min-height: 100%;
      padding: 0 2px;
      border: none;
      border-radius: 0;
      background: none;
      box-shadow: none;
    }
    .group .pair button:first-child {
      padding-inline-start: 12px;
    }
    .group .pair button:last-child {
      padding-inline-end: 12px;
    }
    /* (:nth-child: no such edges for the lamp, wherever it is) */
    .group button:disabled {
      cursor: default;
    }
    .group .pair :is(.lights, .blinds, .small):nth-child(n) {
      flex: none;
      min-width: 36px;
      padding: 0;
      color: var(--secondary-text-color, #9b9b9b);
    }
    .group .pair .lights {
      touch-action: none;
    }
    .group .pair .small:nth-child(n) {
      padding: 0 6px;
      color: var(--primary-text-color, #ddd);
    }
    .group .small ha-icon {
      flex: none;
    }
    .group .pair .small.active:nth-child(n) {
      color: var(--primary-color, #03a9f4);
    }
    .group .pair .small:is(.heating, .cooling) .text {
      color: var(--primary-text-color, #ddd);
    }
    .group .pair .small.heating:nth-child(n) {
      color: var(--state-climate-heat-color, #ff9800);
    }
    .group .pair .small.cooling:nth-child(n) {
      color: var(--state-climate-cool-color, #2196f3);
    }
    .group .sign.light {
      color: var(--state-light-active-color, var(--amber-color, #ffc107));
    }
    .group .sign.cover {
      color: var(--state-cover-active-color, #926bc7);
    }
    .group .pair .blinds.on:nth-child(n) {
      color: var(--state-cover-active-color, #926bc7);
    }
    .group .pair .lights.on:nth-child(n) {
      color: var(--state-light-active-color, var(--amber-color, #ffc107));
    }
    /* tiles: one width, the name above, a room's lights as a slider below it */
    .groups :is(.group.tiles, .tiles .line) > :is(button, .pair) {
      flex: none;
      height: auto;
      padding: 8px;
      border-radius: var(--ha-card-border-radius, 12px);
    }
    .groups :is(.group.tiles:not(.grid), .tiles:not(.grid) .line) > :is(button, .pair) {
      width: 176px;
    }
    .groups :is(.group.tiles, .tiles .line, .tiles .pair) > button {
      justify-content: flex-start;
      gap: 10px;
      min-height: 0;
      font-size: 14px;
      --mdc-icon-size: 24px;
    }
    .groups .group.tiles .pair {
      flex-direction: column;
      gap: 8px;
    }
    .groups .group.tiles .pair > button {
      min-height: 32px;
      padding: 0;
    }
    .groups .group.tiles :is(.group.tiles, .tiles .line) > button {
      min-height: 50px;
    }
    .says {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
      text-align: start;
    }
    .groups .group.tiles .says > * {
      display: block;
      overflow-x: clip;
      text-overflow: ellipsis;
    }
    /* (a long name ends in dots; only across, or its letters lose their feet) */
    .groups .group.tiles .pair > button > .text,
    .groups :is(.group.tiles, .tiles .line) > button > .text {
      min-width: 0;
      overflow-x: clip;
      text-overflow: ellipsis;
    }
    .groups .group.tiles .joined {
      align-self: center;
    }
    /* at the end of its row: whether the room is heating */
    .groups .group.tiles button > :is(.text, .says) + small {
      margin-inline-start: auto;
    }
    .groups .group.tiles button > small {
      --mdc-icon-size: 20px;
    }
    /* what there is to switch, side by side: as large as a finger */
    .below-name {
      display: flex;
      gap: 8px;
    }
    .groups .group.tiles .below-name > button:nth-child(n) {
      flex: 1 1 0;
      justify-content: center;
      gap: 4px;
      width: auto;
      min-height: 40px;
      border-radius: 10px;
      background: color-mix(in srgb, currentColor 14%, transparent);
      --mdc-icon-size: 20px;
    }
    /* (a text needs its room) */
    .groups .group.tiles .below-name > .small:has(.text):nth-child(n) {
      flex: 1 0 auto;
      max-width: 100%;
      box-sizing: border-box;
    }
    /* (as bright as the room, from the left) */
    .groups .group.tiles .below-name > .lights:nth-child(n) {
      background: linear-gradient(to right, color-mix(in srgb, currentColor 30%, transparent) var(--bright), color-mix(in srgb, currentColor 14%, transparent) 0);
      touch-action: pan-y;
    }
    .groups .group.tiles:not(.grid) .lines {
      align-items: flex-end;
      row-gap: 14px;
    }
    .groups .group.tiles:not(.grid) .floor {
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
    }
    /* a grid: all of one width; below the house over the whole card, as many columns as wanted where they fit (--least: one is never narrower) */
    .groups .group.grid,
    .groups .grid .line {
      display: grid;
      grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
      max-width: 100%;
    }
    .groups.below .group.grid,
    .groups.below .grid .line {
      --least: 130px;
      width: 100%;
      gap: 8px;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, max(var(--least), (100% - (var(--columns) - 1) * 8px) / var(--columns) - 0.1px)), 1fr));
    }
    .groups.below .group.grid.tiles,
    .groups.below .grid.tiles .line {
      --least: 150px;
    }
    .groups .grid > :is(.lines, .joined) {
      grid-column: 1 / -1;
    }
    .groups .grid .lines {
      flex-flow: column;
      align-items: stretch;
      gap: 14px;
    }
    .groups .grid .floor {
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }
    .grid .joined button {
      flex: 1;
    }
    /* (the names one below the other; the room left goes to the name's button) */
    .groups .grid :not(.joined) > button:has(> ha-icon + :is(.text, .says)),
    .groups .group.grid > button:has(> ha-icon + :is(.text, .says)) {
      justify-content: flex-start;
    }
    .groups .grid .pair > button:has(> :is(.text, .says)):not(.small) {
      flex: 1;
    }
    .groups .grid button > .text {
      min-width: 0;
      overflow-x: clip;
      text-overflow: ellipsis;
    }
    .group small {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: 11px;
      font-weight: 400;
      color: var(--secondary-text-color, #9b9b9b);
      --mdc-icon-size: 14px;
    }
    .group .heating ha-icon {
      color: var(--state-climate-heat-color, #ff9800);
    }
    .group .cooling ha-icon {
      color: var(--state-climate-cool-color, #2196f3);
    }
    .groups:is(.top-left, .bottom-left, .below) .list {
      left: 0;
    }
    .groups:is(.top-right, .bottom-right) .list {
      right: 0;
    }
    .group .list button {
      flex: none;
      justify-content: flex-start;
      gap: 10px;
      border-color: transparent;
      border-radius: 8px;
      background: none;
      box-shadow: none;
    }
    .group .list button:is(:hover, .hover) {
      background: color-mix(in srgb, var(--primary-text-color, #eee) 8%, transparent);
    }
    .group .list button.active {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 22%, transparent);
    }
    .views button {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      display: grid;
      place-items: center;
      padding: 0;
      cursor: pointer;
      --mdc-icon-size: 20px;
    }
    .outage {
      position: absolute;
      left: 50%;
      top: 12px;
      transform: translateX(-50%);
      z-index: 3;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      border-radius: 18px;
      background: var(--error-color, #db4437);
      color: #fff;
      font-weight: 500;
      animation: homeslice-alert 1.2s ease-in-out infinite;
    }
    .layers-open {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      display: grid;
      place-items: center;
      padding: 0;
      cursor: pointer;
      --mdc-icon-size: 20px;
    }
    .layers {
      position: absolute;
      z-index: 3;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--card-background-color, rgba(20, 24, 28, 0.92));
      color: var(--primary-text-color, #ddd);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
      font-size: 13px;
    }
    /* the layers open beside the controls, into the card */
    .controls.bottom-left .layers,
    .controls.bottom-right .layers {
      bottom: calc(100% + 6px);
    }
    .controls.top-left .layers,
    .controls.top-right .layers {
      top: calc(100% + 6px);
    }
    .controls.top-left .layers,
    .controls.bottom-left .layers {
      left: 0;
    }
    .controls.top-right .layers,
    .controls.bottom-right .layers {
      right: 0;
    }
    .layers label {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .roof-toggle {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      display: grid;
      place-items: center;
      cursor: pointer;
    }
    .roof-toggle.on {
      color: var(--primary-color, #03a9f4);
    }
    .labels-toggle {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      display: grid;
      place-items: center;
      cursor: pointer;
    }
    .labels-toggle.on {
      color: var(--primary-color, #03a9f4);
    }
    .walk-open,
    .menu-open,
    .all-off {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      display: grid;
      place-items: center;
      padding: 0;
      cursor: pointer;
      --mdc-icon-size: 20px;
    }
    .walk-close {
      position: absolute;
      right: 12px;
      top: 12px;
      z-index: 4;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: none;
      background: rgba(20, 24, 28, 0.75);
      color: #fff;
      display: grid;
      place-items: center;
      cursor: pointer;
    }
    .walk-hint {
      position: absolute;
      left: 50%;
      top: 12px;
      transform: translateX(-50%);
      padding: 4px 12px;
      border-radius: 12px;
      background: rgba(20, 24, 28, 0.6);
      color: #fff;
      font-size: 12px;
      pointer-events: none;
    }
    .stick {
      position: absolute;
      left: 20px;
      bottom: 20px;
      z-index: 4;
      width: 110px;
      height: 110px;
      border-radius: 50%;
      background: rgba(20, 24, 28, 0.35);
      border: 2px solid rgba(255, 255, 255, 0.5);
      touch-action: none;
    }
    .stick i {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 44px;
      height: 44px;
      margin: -22px 0 0 -22px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.8);
      transform: translate(var(--sx, 0px), var(--sy, 0px));
    }
    .time-travel-open {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      display: grid;
      place-items: center;
      padding: 0;
      cursor: pointer;
      --mdc-icon-size: 20px;
    }
    .time-travel {
      position: absolute;
      left: 12px;
      right: 12px;
      bottom: 12px;
      z-index: 3;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      border-radius: 14px;
      background: var(--card-background-color, rgba(20, 24, 28, 0.9));
      color: var(--primary-text-color, #ddd);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
    }
    .time-travel button {
      border: none;
      background: none;
      color: inherit;
      padding: 4px;
      cursor: pointer;
      display: grid;
      place-items: center;
    }
    .time-travel .track {
      position: relative;
      flex: 1;
      display: flex;
      align-items: center;
    }
    .time-travel input {
      width: 100%;
    }
    .time-travel .tick {
      position: absolute;
      top: -6px;
      width: 2px;
      height: 6px;
      background: var(--primary-color, #03a9f4);
      opacity: 0.6;
      pointer-events: none;
    }
    .time-travel .when {
      font-variant-numeric: tabular-nums;
      min-width: 4.5em;
      text-align: right;
    }
    .shortcuts {
      position: absolute;
      right: 12px;
      bottom: 12px;
      display: flex;
      flex-wrap: wrap-reverse;
      justify-content: flex-end;
      gap: 6px;
      max-width: 60%;
      z-index: 2;
    }
    .shortcuts button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 36px;
      padding: 0 12px 0 10px;
      border-radius: 18px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.2));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #ddd);
      font: inherit;
      font-size: 13px;
      cursor: pointer;
      touch-action: manipulation;
      --mdc-icon-size: 18px;
    }
    /* summaries: Home Assistant's entity badges (a pill on the card's background, the icon
       in its state colour, a small name above the state), with HA's own theme variables */
    .summary {
      position: absolute;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      max-width: calc(100% - 24px);
      z-index: 2;
      pointer-events: none;
    }
    .summary.column {
      flex-direction: column;
      flex-wrap: nowrap;
    }
    .summaries-below {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 4px 12px 12px;
    }
    /* below the house the badges wrap onto more lines on a narrow card, centred */
    .summaries-below .summary {
      position: static;
      justify-content: center;
      max-width: none;
    }
    .below-cards {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
    }
    .below-cards .card-overlay {
      position: static;
      max-width: 100%;
    }
    .summaries-below .summary.column {
      flex-direction: row;
    }
    .badge {
      pointer-events: auto;
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: var(--ha-badge-size, 36px);
      min-width: var(--ha-badge-size, 36px);
      padding: 0 12px 0 8px;
      box-sizing: border-box;
      border-radius: var(--ha-badge-border-radius, calc(var(--ha-badge-size, 36px) / 2));
      background: var(--ha-card-background, var(--card-background-color, #1c1c1c));
      -webkit-backdrop-filter: var(--ha-card-backdrop-filter, none);
      backdrop-filter: var(--ha-card-backdrop-filter, none);
      border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, rgba(255, 255, 255, 0.12)));
      box-shadow: var(--ha-card-box-shadow, none);
      color: var(--primary-text-color, #e1e1e1);
      font: inherit;
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;
      --mdc-icon-size: 18px;
    }
    /* light badges dim with a drag up or down, like the lamp buttons */
    .badge.lights {
      touch-action: none;
    }
    .badge ha-icon {
      display: flex;
      color: var(--badge-color);
      line-height: 0;
    }
    .badge .info {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      text-align: start;
      padding-inline-end: 4px;
    }
    .badge .badge-name {
      font-size: 10px;
      font-weight: 500;
      line-height: 10px;
      letter-spacing: 0.1px;
      color: var(--secondary-text-color, #9b9b9b);
      white-space: nowrap;
    }
    .badge .badge-state {
      font-size: 12px;
      font-weight: 500;
      line-height: 16px;
      letter-spacing: 0.1px;
      color: var(--primary-text-color, #e1e1e1);
      white-space: nowrap;
    }
    .summary.icons .badge {
      width: var(--ha-badge-size, 36px);
      padding: 0;
      justify-content: center;
    }
    .shortcuts button.on {
      background: #ffcf6b;
      color: #3a2a05;
      border-color: #ffe6ad;
    }
    .readout {
      position: absolute;
      right: 12px;
      bottom: 12px;
      padding: 4px 10px;
      border-radius: 10px;
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--secondary-text-color, #aaa);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      pointer-events: none;
    }
    .label {
      position: absolute;
      z-index: 1;
      transform: translate(-50%, -50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      pointer-events: none;
    }
    .label button.name {
      pointer-events: auto;
      background: none;
      border: none;
      padding: 2px 6px;
      display: flex;
      flex-direction: column;
      align-items: center;
      cursor: pointer;
      font: inherit;
      color: #fff;
      text-shadow: 0 0 3px #000, 0 0 6px #000;
    }
    .label {
      transition: opacity 0.16s;
    }
    /* labels of the floors that slid away while one below is hovered */
    .label.faded {
      opacity: 0;
    }
    .label.faded button {
      pointer-events: none;
    }
    .label span.name {
      font-size: 12px;
      font-weight: 500;
      /* long names break between words instead of running over the next room */
      max-width: 9em;
      text-align: center;
      line-height: 1.15;
    }
    .label span.name ha-icon {
      --mdc-icon-size: 20px;
      filter: drop-shadow(0 0 2px #000) drop-shadow(0 0 4px rgba(0, 0, 0, 0.6));
    }
    .label span.temp {
      font-size: 11px;
      opacity: 0.85;
      display: inline-flex;
      align-items: center;
      gap: 2px;
    }
    .label span.value {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .group .alerts ha-icon {
      color: var(--warning-color, #ffa600);
    }
    .group .alerts .hard {
      color: var(--error-color, #db4437);
    }
    .group .alerts .dot {
      flex: none;
      width: 9px;
      height: 9px;
      border-radius: 50%;
    }
    .label i.dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.7);
    }
    .label span.temp ha-icon {
      --mdc-icon-size: 13px;
    }
    .label.alert button.name {
      background: var(--error-color, #db4437);
      color: #fff;
      animation: homeslice-alert 1.2s ease-in-out infinite;
    }
    .label.note button.name {
      background: #e8913a;
      color: #fff;
    }
    .label.alert span.temp {
      opacity: 1;
    }
    @keyframes homeslice-alert {
      50% {
        box-shadow: 0 0 0 8px rgba(219, 68, 55, 0.35);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .label.alert button.name {
        animation: none;
      }
    }
    .media {
      display: grid;
      gap: 12px;
      padding: 4px 4px 8px;
    }
    .media .now {
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .media .art {
      width: 64px;
      height: 64px;
      border-radius: 8px;
      object-fit: cover;
      flex: none;
    }
    .media .art.blank {
      display: grid;
      place-items: center;
      background: var(--secondary-background-color, rgba(127, 127, 127, 0.2));
      color: var(--secondary-text-color);
    }
    .media .what {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    .media .what strong,
    .media .what span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .media .what span {
      color: var(--secondary-text-color);
      font-size: 13px;
    }
    .media .controls {
      display: flex;
      justify-content: center;
      gap: 12px;
    }
    .media-button {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: none;
      background: var(--secondary-background-color, rgba(127, 127, 127, 0.2));
      color: var(--primary-text-color);
      display: grid;
      place-items: center;
      cursor: pointer;
    }
    .media-button.big {
      width: 56px;
      height: 56px;
      background: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #fff);
    }
    .media-button.on {
      color: var(--primary-color, #03a9f4);
    }
    .media .volume {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .media .volume input {
      flex: 1;
    }
    .media .volume span {
      width: 44px;
      text-align: right;
      font-size: 13px;
    }
    .media .sources {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .media .sources button,
    .media .details {
      border: 1px solid var(--divider-color, #ccc);
      background: none;
      color: var(--primary-text-color);
      border-radius: 16px;
      padding: 6px 12px;
      cursor: pointer;
    }
    .media .sources button.on {
      background: var(--primary-color, #03a9f4);
      border-color: transparent;
      color: var(--text-primary-color, #fff);
    }
    .media .details {
      justify-self: start;
    }
    .rule-ring {
      position: absolute;
      width: 34px;
      height: 34px;
      margin: -17px 0 0 -17px;
      border-radius: 50%;
      border: 3px solid var(--ring);
      pointer-events: none;
      animation: rule-ring 1.4s ease-out infinite;
    }
    @keyframes rule-ring {
      from {
        transform: scale(0.6);
        opacity: 1;
      }
      to {
        transform: scale(1.8);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .rule-ring {
        animation: none;
      }
    }
    .tip {
      position: absolute;
      display: grid;
      gap: 2px;
      max-width: 260px;
      padding: 6px 10px;
      border-radius: 8px;
      background: rgba(20, 24, 28, 0.92);
      color: #fff;
      font-size: 12px;
      pointer-events: none;
      z-index: 5;
    }
    .tip small {
      color: rgba(255, 255, 255, 0.7);
      font-size: 11px;
    }
    .toast {
      position: absolute;
      /* over the labels and lamp buttons: a tap on Undo is never one on a lamp */
      z-index: 5;
      left: 50%;
      bottom: 64px;
      transform: translateX(-50%);
      max-width: calc(100% - 32px);
      padding: 6px 14px;
      border-radius: 16px;
      background: rgba(20, 24, 28, 0.85);
      color: #fff;
      font-size: 13px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      pointer-events: none;
      animation: note-in 0.18s ease-out;
    }
    .toast.undo {
      display: flex;
      align-items: center;
      gap: 12px;
      pointer-events: auto;
      padding-right: 6px;
    }
    .toast.undo button {
      border: 0;
      border-radius: 12px;
      padding: 4px 10px;
      background: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #fff);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    @keyframes note-in-top {
      from {
        opacity: 0;
        transform: translateY(-6px);
      }
    }
    @keyframes note-in {
      from {
        opacity: 0;
        transform: translate(-50%, 6px);
      }
    }
    .dim {
      position: absolute;
      transform: translate(-50%, calc(-100% - 8px));
      width: 44px;
      height: 120px;
      border-radius: 14px;
      background: rgba(20, 24, 28, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.25);
      overflow: hidden;
      pointer-events: none;
      display: grid;
      align-items: end;
    }
    .dim .bar {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      background: linear-gradient(#ffe7a8, #ffc451);
    }
    .dim span {
      position: relative;
      text-align: center;
      font-size: 12px;
      font-weight: 600;
      color: #fff;
      text-shadow: 0 0 3px #000;
      padding-bottom: 6px;
    }
    .lamp {
      pointer-events: auto;
      touch-action: none;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(20, 24, 28, 0.85);
      color: #c9d1d9;
      display: grid;
      place-items: center;
      cursor: pointer;
      padding: 0;
      --mdc-icon-size: 22px;
    }
    .energy-label {
      position: absolute;
      transform: translate(-50%, calc(-100% - 10px));
      display: grid;
      grid-template-columns: auto auto;
      align-items: center;
      column-gap: 6px;
      padding: 4px 10px 4px 8px;
      border-radius: 10px;
      border: 1px solid var(--energy);
      background: rgba(20, 24, 28, 0.85);
      color: #eef1f4;
      pointer-events: none;
      white-space: nowrap;
      --mdc-icon-size: 18px;
    }
    /* compact (icon and battery) so it doesn't cover room names; the rest is in its title */
    .person {
      position: absolute;
      transform: translate(-50%, -100%);
      width: 30px;
      height: 30px;
      padding: 0;
      border-radius: 50%;
      border: 2px solid var(--person);
      background: var(--card-background-color, #fff);
      color: var(--person);
      font-weight: 600;
      overflow: hidden;
      cursor: pointer;
      pointer-events: auto;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
    }
    .person img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .sun-time {
      position: absolute;
      transform: translate(-50%, -130%);
      font-size: 11px;
      color: #ffb347;
      text-shadow: 0 0 3px rgba(0, 0, 0, 0.7);
      white-space: nowrap;
      pointer-events: none;
    }
    .piece-badge {
      position: absolute;
      transform: translate(-50%, -100%);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px 2px 5px;
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.6);
      background: rgba(20, 24, 28, 0.85);
      color: #fff;
      font: inherit;
      font-size: 11px;
      white-space: nowrap;
      cursor: pointer;
      pointer-events: auto;
      --mdc-icon-size: 14px;
    }
    .piece-badge.urgent {
      background: #f0a020;
    }
    .dock-alert {
      position: absolute;
      transform: translate(-50%, -50%);
      width: 30px;
      height: 30px;
      border-radius: 50%;
      border: 2px solid #fff;
      background: #f0a020;
      color: #fff;
      display: grid;
      place-items: center;
      padding: 0;
      cursor: pointer;
      pointer-events: auto;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
      --mdc-icon-size: 18px;
    }
    .robot-label {
      position: absolute;
      /* under the room names, which stay tappable */
      z-index: 0;
      transform: translate(-50%, calc(-100% - 6px));
      display: flex;
      align-items: center;
      gap: 3px;
      padding: 2px 7px 2px 4px;
      border-radius: 12px;
      border: 1px solid var(--robot);
      background: rgba(20, 24, 28, 0.85);
      color: #eef1f4;
      white-space: nowrap;
      cursor: pointer;
      font: inherit;
      --mdc-icon-size: 18px;
    }
    .robot-label ha-icon {
      color: var(--robot);
    }
    .robot-label .value {
      font-size: 11px;
      font-weight: 600;
    }
    .energy-label.left {
      transform: translate(-100%, -50%);
    }
    .energy-label.right {
      transform: translate(0, -50%);
    }
    svg.leaders {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      overflow: visible;
    }
    svg.leaders line {
      stroke-width: 1;
      opacity: 0.7;
    }
    .energy-label ha-icon {
      grid-row: span 2;
      color: var(--energy);
    }
    .energy-label .name {
      font-size: 11px;
      opacity: 0.8;
    }
    .energy-label .value {
      font-size: 13px;
      font-weight: 600;
    }
    .lamp.single {
      position: absolute;
      transform: translate(-50%, -50%);
      width: 30px;
      height: 30px;
      --mdc-icon-size: 17px;
    }
    .lamp.on {
      background: #ffcf6b;
      border-color: #ffe6ad;
      color: #3a2a05;
      box-shadow: 0 0 14px rgba(255, 207, 107, 0.6);
    }
    /* lamp_style: icon — just the bulb, readable on any floor through its shadow; the
       button keeps its size so it stays easy to hit */
    ha-card.bare-lamps .lamp {
      background: none;
      border: none;
      color: #fff;
      --mdc-icon-size: 26px;
      filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 4px rgba(0, 0, 0, 0.45));
    }
    ha-card.bare-lamps .lamp.single {
      --mdc-icon-size: 20px;
    }
    ha-card.bare-lamps .lamp.on {
      background: none;
      box-shadow: none;
      color: #ffd27a;
      filter: drop-shadow(0 0 5px rgba(255, 200, 90, 0.95)) drop-shadow(0 0 12px rgba(255, 190, 70, 0.6)) drop-shadow(0 1px 1px rgba(0, 0, 0, 0.5));
    }
    ha-card {
      position: relative;
    }
    ha-card.night-dim {
      filter: brightness(var(--night-brightness, 0.4));
      transition: filter 2s;
    }
    .weather {
      position: absolute;
      right: 12px;
      top: 8px;
      z-index: 2;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 16px;
      border: none;
      background: color-mix(in srgb, var(--card-background-color, #fff) 70%, transparent);
      color: var(--primary-text-color);
      font: inherit;
      font-size: 16px;
      cursor: pointer;
      --mdc-icon-size: 22px;
    }
    .weather.below-clock {
      top: 48px;
    }
    .clock {
      position: absolute;
      right: 12px;
      top: 8px;
      z-index: 2;
      font-size: 28px;
      font-weight: 300;
      font-variant-numeric: tabular-nums;
      color: var(--primary-text-color);
      text-shadow: 0 0 6px var(--card-background-color, #fff);
      pointer-events: none;
    }
    .levels {
      position: absolute;
      left: 8px;
      top: 8px;
      z-index: 2;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    /* narrow cards (phones): the floors become a row of chips above the house */
    @container homeslice (max-width: 600px) {
      /* the floors are a row along the top: the weather and the clock go below it */
      ha-card:not(.no-row) :is(.weather, .clock) {
        top: 60px;
      }
      ha-card:not(.no-row) .weather.below-clock {
        top: 100px;
      }
      /* what a tap did: top left, below the floors, clear of the house and the controls */
      .toast {
        left: 8px;
        top: 60px;
        bottom: auto;
        /* the clock and the weather are on the right */
        max-width: 58%;
        transform: none;
        animation: note-in-top 0.18s ease-out;
      }
      .levels {
        position: static;
        flex-direction: row;
        overflow-x: auto;
        padding: 4px 4px 8px;
        scrollbar-width: none;
      }
      .levels button {
        min-height: 40px;
        white-space: nowrap;
        flex: none;
      }
    }
    .levels button {
      min-height: 44px;
      min-width: 44px;
      padding: 0 14px;
      border-radius: 12px;
      border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.15));
      background: var(--card-background-color, rgba(20, 24, 28, 0.85));
      color: var(--primary-text-color, #eee);
      font: inherit;
      font-size: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    /* the letters in the middle, not their line (fonts leave more room below or above) */
    :is(.levels, .group) button .text {
      text-box: trim-both cap alphabetic;
    }
    .levels button.hover {
      border-color: var(--primary-color);
    }
    .side-view {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      /* over the canvas, under the labels */
      z-index: 0;
      background: var(--ha-card-background, var(--card-background-color, #1c1f24));
    }
    .side-view .room {
      fill: color-mix(in srgb, var(--primary-text-color, #e6e6e6) 14%, transparent);
      cursor: pointer;
      transition: fill 0.3s;
    }
    .side-view .room:hover {
      fill: color-mix(in srgb, var(--primary-text-color, #e6e6e6) 22%, transparent);
    }
    .side-view .room.on {
      fill: color-mix(in srgb, #ffc35a 45%, transparent);
    }
    .side-view .bar {
      /* solid: walls and slabs meeting show no seams */
      fill: color-mix(in srgb, var(--primary-text-color, #e6e6e6) 82%, var(--ha-card-background, var(--card-background-color, #1c1f24)));
    }
    .side-view .window {
      fill: color-mix(in srgb, #7fb6d8 55%, transparent);
    }
    .side-view .door {
      fill: color-mix(in srgb, #b08360 60%, transparent);
    }
    .side-view .step {
      fill: color-mix(in srgb, var(--primary-text-color, #e6e6e6) 35%, transparent);
    }
    .side-view .roof {
      fill: color-mix(in srgb, #b4553f 30%, transparent);
      stroke: var(--primary-text-color, #e6e6e6);
      stroke-width: 0.06;
      stroke-linejoin: round;
    }
    .side-view .railing {
      fill: none;
      stroke: var(--primary-text-color, #e6e6e6);
      stroke-width: 0.05;
      opacity: 0.7;
    }
    .side-view .ground {
      stroke: var(--secondary-text-color, #999);
      stroke-width: 0.05;
    }
    .levels button.section {
      justify-content: flex-start;
      gap: 6px;
    }
    .levels button.section ha-icon {
      --mdc-icon-size: 18px;
      flex: none;
    }
    .levels button.active {
      border-color: var(--primary-color);
      box-shadow: inset 0 0 0 1px var(--primary-color);
      font-weight: 500;
    }
    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 10;
      background: rgba(0, 0, 0, 0.55);
      display: grid;
      place-items: center;
      animation: fade 0.18s ease-out;
    }
    .backdrop.previewed {
      position: absolute;
      place-items: start center;
      padding: 12px 0;
      overflow: auto;
      animation: none;
    }
    .previewed .popup {
      max-height: none;
      animation: none;
    }
    .popup {
      width: min(var(--popup-width, 1100px), calc(100vw - 48px));
      max-height: calc(100vh - 48px);
      overflow: auto;
      box-sizing: border-box;
      padding: 20px 24px 24px;
      border-radius: var(--ha-card-border-radius, 16px);
      background: var(--card-background-color, #1c1f24);
      color: var(--primary-text-color, #eee);
      box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
      animation: rise 0.22s ease-out;
    }
    .popup header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 8px;
    }
    .popup h2 {
      margin: 0;
      font-size: 22px;
      font-weight: 600;
    }
    .popup header .temp {
      color: var(--secondary-text-color);
    }
    .popup h3 {
      margin: 16px 0 8px;
      font-size: 14px;
      font-weight: 500;
      color: var(--secondary-text-color);
    }
    /* columns of 260px or more, as many as fit, or as the card's popups: say at most */
    .popup .cards {
      --most: var(--popup-columns, 100);
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(max(260px, calc((100% - (var(--most) - 1) * 8px) / var(--most) - 0.1px)), 1fr));
      gap: 8px;
    }
    /* a card over several columns: the whole row where the screen hasn't as many (see spanClasses) */
    /* beside the editor: moved by hand, wider at the right edge */
    .cards.placing {
      touch-action: pan-y;
      user-select: none;
    }
    .cards.placing > * {
      position: relative;
      border-radius: var(--ha-card-border-radius, 12px);
      outline: 2px dashed transparent;
      outline-offset: 1px;
    }
    .cards.placing > .over {
      outline-color: color-mix(in srgb, var(--primary-color, #03a9f4) 60%, transparent);
    }
    .cards.placing > .picked {
      outline: 2px solid var(--primary-color, #03a9f4);
    }
    .cards.placing > .moving {
      opacity: 0.4;
    }
    /* (its right edge, and where a card is dropped) */
    .cards.placing > :is(.over, .picked)::after,
    .cards.placing > [data-drop]::before {
      content: "";
      position: absolute;
      z-index: 1;
      border-radius: 4px;
      background: var(--primary-color, #03a9f4);
    }
    .cards.placing > :is(.over, .picked)::after {
      right: 5px;
      top: calc(50% - 16px);
      width: 6px;
      height: 32px;
    }
    .cards.placing > [data-drop="left"]::before,
    .cards.placing > [data-drop="right"]::before {
      top: 0;
      bottom: 0;
      width: 6px;
    }
    .cards.placing > [data-drop="left"]::before {
      left: -7px;
    }
    .cards.placing > [data-drop="right"]::before {
      right: -7px;
    }
    .cards.placing > [data-drop="top"]::before,
    .cards.placing > [data-drop="bottom"]::before {
      left: 0;
      right: 0;
      height: 6px;
    }
    .cards.placing > [data-drop="top"]::before {
      top: -7px;
    }
    .cards.placing > [data-drop="bottom"]::before {
      bottom: -7px;
    }
    .popup .cards > .wide {
      grid-column: 1 / -1;
    }
    @media (min-width: 645px) {
      .popup .cards > .span-2 {
        grid-column: span 2;
      }
    }
    @media (min-width: 910px) {
      .popup .cards > .span-3 {
        grid-column: span 3;
      }
    }
    .menu {
      display: grid;
      gap: 12px;
      padding: 8px 0 12px;
    }
    /* the menu's head stays, its rooms scroll */
    .popup.with-menu {
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .popup.with-menu > * {
      flex: none;
    }
    .popup.with-menu > .menu-body {
      flex: 0 1 auto;
      min-height: 0;
      overflow: auto;
    }
    /* a phone on its side: too low for a head that stays, all of it scrolls */
    @media (max-height: 500px) {
      .popup.with-menu {
        display: block;
        overflow: auto;
      }
      .popup.with-menu > .menu-body {
        overflow: visible;
      }
    }
    /* several cards stand out from it as on the dashboard (or a colour of the theme's) */
    .popup.more-cards {
      background: var(--homeslice-popup-background, var(--primary-background-color, #111));
    }
    .popup:focus {
      outline: none;
    }
    .backdrop > .turn-back {
      position: absolute;
    }
    .menu .tabs,
    .menu .menu-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .menu button,
    .menu select {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      padding: 0 16px;
      border: 1px solid var(--divider-color, #444);
      border-radius: 22px;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
      --mdc-icon-size: 20px;
    }
    .menu select {
      background: var(--card-background-color, #1c1f24);
    }
    .menu .tabs button {
      flex: 1;
      min-height: 56px;
      padding: 6px 12px;
      border-radius: 14px;
      text-align: left;
      --mdc-icon-size: 24px;
    }
    .menu .tabs button[aria-pressed="true"] {
      border-color: var(--primary-color, #03a9f4);
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
    }
    .menu .tabs small {
      display: block;
      color: var(--secondary-text-color);
    }
    .menu .done {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: var(--secondary-text-color);
    }
    .menu .done button {
      border-color: transparent;
      background: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #fff);
    }
    .menu button[data-radio][aria-pressed="true"] {
      border-color: var(--primary-color, #03a9f4);
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
    }
    .signal-scale {
      display: inline-flex;
      margin-left: 4px;
      border-radius: 4px;
      overflow: hidden;
    }
    .signal-scale i {
      width: 8px;
      height: 8px;
    }
    .signal-mark span {
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 180px;
    }
    .signal-hint {
      margin: 0;
      color: var(--secondary-text-color);
    }
    .signal-hint.mesh {
      margin-bottom: 8px;
    }
    .signals {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
      gap: 8px;
    }
    .signals button,
    .signals .point {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      padding: 6px 12px;
      border: 1px solid var(--divider-color, #444);
      border-radius: 12px;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .signals ha-icon {
      color: var(--signal);
    }
    .signals .who {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .signals small {
      display: block;
      color: var(--secondary-text-color);
    }
    .label .value-icon {
      --mdc-icon-size: 12px;
      width: 12px;
      height: 12px;
      margin-right: 2px;
      vertical-align: -1px;
    }
    /* rooms side by side, each with its tiles below its name */
    .menu-rooms {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
      gap: 0 16px;
    }
    .menu-rooms .cards {
      grid-template-columns: 1fr;
    }
    .popup .close {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: none;
      background: rgba(127, 127, 127, 0.15);
      color: inherit;
      cursor: pointer;
      display: grid;
      place-items: center;
    }
    .popup .empty {
      color: var(--secondary-text-color);
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
    @keyframes rise {
      from {
        transform: translateY(16px);
        opacity: 0;
      }
    }
    .popup .grabber {
      display: none;
    }
    /* phones: a bottom sheet, swiped down to close */
    @media (max-width: 600px) {
      .backdrop {
        place-items: end stretch;
      }
      .popup {
        width: 100%;
        max-height: 88vh;
        padding: 0 16px calc(16px + env(safe-area-inset-bottom, 0px));
        border-radius: var(--ha-card-border-radius, 16px) var(--ha-card-border-radius, 16px) 0 0;
        animation: slide-up 0.24s ease-out;
        transition: transform 0.2s ease-out;
      }
      .popup .grabber {
        display: block;
        position: sticky;
        top: 0;
        height: 24px;
        margin: 0 -16px;
        background: inherit;
        touch-action: none;
        cursor: grab;
        z-index: 1;
      }
      .popup .grabber::after {
        content: "";
        position: absolute;
        left: 50%;
        top: 9px;
        width: 40px;
        height: 5px;
        margin-left: -20px;
        border-radius: 3px;
        background: var(--divider-color, rgba(127, 127, 127, 0.5));
      }
      .popup header {
        touch-action: none;
      }
      .popup .cards {
        grid-template-columns: 1fr;
      }
    }
    @keyframes slide-up {
      from {
        transform: translateY(100%);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .backdrop,
      .popup {
        animation: none;
      }
    }
    .overlay {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      color: var(--secondary-text-color);
    }
    .overlay.empty {
      padding: 16px;
      text-align: center;
      align-content: center;
      gap: 4px;
    }
    .overlay.empty p {
      margin: 0 0 4px;
    }
    .overlay.empty button {
      margin-top: 8px;
      padding: 8px 16px;
      border: none;
      border-radius: 18px;
      background: var(--primary-color);
      color: var(--text-primary-color, #fff);
      font: inherit;
      cursor: pointer;
    }
    .overlay.error {
      color: var(--error-color);
      padding: 16px;
      text-align: center;
    }
    .issues {
      padding: 8px 16px 12px;
      font-size: 13px;
      color: var(--secondary-text-color);
    }
    .issues li.error b {
      color: var(--error-color);
    }
    .issues li.warning b {
      color: var(--warning-color);
    }
  `;
}
