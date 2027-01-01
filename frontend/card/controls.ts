// The card's `controls:`: its buttons in groups, each in a corner or below the house, as a row, a
// column or a list that opens. Without it, the card's own options (`walk`, `all_off`, `buttons`…) put them where they
// have always been.

import type { HomesliceCardConfig, ShortcutButton } from "./homeslice-card";
import type { PopupOverride } from "./popup";

export const TOOLS = ["all_off", "menu", "walk", "time_travel", "layers", "roof", "labels", "turn"] as const;
export type Tool = (typeof TOOLS)[number];
export const CORNERS = ["top_left", "top_right", "bottom_left", "bottom_right"] as const;
export type Corner = (typeof CORNERS)[number];
export const POSITIONS = [...CORNERS, "below"] as const;
export type Position = (typeof POSITIONS)[number];
export const LAYOUTS = ["auto", "column", "row", "grid", "dropdown"] as const;
export const STYLES = ["badges", "tiles"] as const;
/** What a room's button can show besides its name, in the order it usually does, and what it shows unless told. */
export const ROOM_SHOWS = ["icon", "alerts", "heating", "temperature", "cover", "light"] as const;
export type RoomShow = (typeof ROOM_SHOWS)[number];
export const ROOM_USUAL: readonly RoomShow[] = ["icon", "heating", "light"];

/** What a room's tile can switch. */
export const ROOM_SWITCHES = ["heating", "cover", "light"] as const;
export type RoomSwitch = (typeof ROOM_SWITCHES)[number];
/** A button on another one (`buttons:`): what a room has to switch, an entity, or one's own with any action. */
export type SmallButton = RoomSwitch | ShortcutButton | Preset;

/** What a room's button shows: as `show` says, else the usual; with `buttons:` that is to read only, so what is a button there isn't shown twice. */
export const showOf = (show: readonly RoomShow[] | undefined, buttons: readonly SmallButton[] | undefined): readonly RoomShow[] =>
  show ?? (buttons ? (["icon", "heating"] as const).filter((x) => x === "icon" || !buttons.includes(x)) : ROOM_USUAL);

/**
 * A room's button from left to right, as `show` lists it: the name follows the icon, else a lamp in
 * front, else it comes first. A room without a lamp has its icon even where only the light is asked for; blinds only where it has some.
 */
export function roomParts(show: readonly RoomShow[], lamp: boolean, blinds = false): (RoomShow | "name")[] {
  const parts: (RoomShow | "name")[] = show.filter((x, i) => ROOM_SHOWS.includes(x) && show.indexOf(x) === i && (lamp || x !== "light") && (blinds || x !== "cover"));
  const icon = parts.indexOf("icon");
  parts.splice(icon >= 0 ? icon + 1 : parts[0] === "light" ? 1 : 0, 0, ...(icon < 0 && !lamp ? (["icon", "name"] as const) : (["name"] as const)));
  return parts;
}

export type Mode = NonNullable<HomesliceCardConfig["mode"]>;
export type Look = NonNullable<HomesliceCardConfig["look"]>;
export const MODES: readonly Mode[] = ["3d", "tilted", "plan", "side"];
export const LOOKS: readonly Look[] = ["day", "night", "auto", "white", "blueprint"];

/** The card's options a button can set, on this device. */
export const SETTABLE = ["mode", "look", "energy", "heating", "heatmap"] as const;
export type Shown = Partial<Pick<HomesliceCardConfig, (typeof SETTABLE)[number]>>;

/** What a tap or a long press (right click) on a room does: opens its panel, goes close to it, shows only that room, or nothing. */
export const ROOM_ACTIONS = ["panel", "highlight", "isolate", "none"] as const;
export type RoomAction = (typeof ROOM_ACTIONS)[number];
/** What turns the house against the drag (`reverse_drag`). */
export const REVERSE_DRAG = ["none", "mouse", "touch", "both"] as const;

/**
 * A button of one's own: opens a room's panel (`room`) or a popup (`popup`), or shows a floor (`level`, `overview`: the whole
 * house) and sets options of the card, together; or does any Lovelace action.
 */
export interface Preset extends Shown {
  name?: string;
  icon?: string;
  level?: string;
  room?: string;
  /** Any of Home Assistant's cards in a popup: one of `popups:` by its name there, or what it shows. */
  popup?: string | PopupOverride;
  /** With `room`: what its button shows. */
  show?: RoomShow[];
  /** Buttons on this one: below its name on a tile, at its end on a badge. For a room, `show` then says only what there is to read. */
  buttons?: SmallButton[];
  tap_action?: Record<string, unknown>;
  hold_action?: Record<string, unknown>;
}

/** Every room (`all`), or these in this order (ids, `level/room` where two floors use one id, or area ids). */
export interface Rooms {
  rooms: "all" | string[];
  /** Every room but these (ids as in `rooms`). */
  exclude?: string[];
  /** What their buttons show, where a room has it and in which order (default: its icon, whether it is heating, its lights). */
  show?: RoomShow[];
  /** Buttons on each of them, instead of the lights and blinds in `show`. */
  buttons?: SmallButton[];
}

/**
 * One thing in a group: every floor or only these (`overview`: the whole house), the rooms, the view modes,
 * the looks, a tool, an entity's button, or a button of one's own.
 */
export type Control = "floors" | "rooms" | "modes" | "looks" | Tool | { floors: string[] } | Rooms | { modes: Mode[] } | { looks: Look[] } | ShortcutButton | Preset;

export interface ControlGroup {
  /** A corner (default `top_left`; groups there share a line where they fit, the first nearest to it) or `below` the house. */
  position?: Position;
  /**
   * `row`, `column`, `grid` (all of one width, in columns) or `dropdown` (one button that opens the list). Default (`auto`): floors in a corner as a column, the
   * rest in a row.
   */
  layout?: (typeof LAYOUTS)[number];
  /** With `grid`: how many beside each other, fewer where they don't fit (default: below the house as many as a floor has, in a corner 2). */
  columns?: number;
  /**
   * `badges` (default): a line each. `tiles`: larger, all of one width: what there is to read in one row (a temperature, an entity's
   * state, whether a room is heating), what there is to switch below it. Bars and dropdowns stay as they are.
   */
  style?: (typeof STYLES)[number];
  /** In a corner: alone on its line, the other groups above or below it (default: beside each other). */
  own_line?: boolean;
  /** Modes and looks as one bar each, of which one is chosen (default); `true`: floors too, `false`: a button each. */
  joined?: boolean;
  /** What a dropdown's button says when it has no floors to name: a text, an icon. */
  name?: string;
  icon?: string;
  items: Control[];
}

const has = (c: Control, key: string) => typeof c === "object" && c !== null && key in c;
export const isEntity = (c: Control): c is ShortcutButton => has(c, "entity");
export const isFloors = (c: Control): c is "floors" | { floors: string[] } => c === "floors" || has(c, "floors");
export const isRooms = (c: Control): c is "rooms" | Rooms => c === "rooms" || has(c, "rooms");
export const isPreset = (c: Control): c is Preset => !isEntity(c) && !isRooms(c) && ["room", "popup", "level", "tap_action", "buttons", ...SETTABLE].some((k) => has(c, k));

/** The buttons on this one, if it says which. */
export const buttonsOf = (c: Control): SmallButton[] | undefined => (typeof c === "object" && c !== null && "buttons" in c && Array.isArray(c.buttons) ? c.buttons : undefined);
/** Everything `controls:` lists, and the buttons on it. */
const itemsOf = (config: HomesliceCardConfig): Control[] =>
  (config.controls ?? []).flatMap((g) => (g?.items ?? []).flatMap((c) => [c, ...(buttonsOf(c) ?? []).filter((b): b is ShortcutButton | Preset => typeof b === "object" && b !== null)]));

/** The modes this item offers (`modes` alone: the house, tilted, the plan, and what the card has itself); null: it's something else. */
export const modesOf = (c: Control, own: Mode = "3d"): Mode[] | null =>
  c === "modes" ? MODES.filter((m) => m !== "side" || own === "side") : typeof c === "object" && c !== null && "modes" in c && Array.isArray(c.modes) ? c.modes.filter((m) => MODES.includes(m)) : null;
/** The looks it offers (`looks` alone: all of them); null: it's something else. */
export const looksOf = (c: Control): Look[] | null => (c === "looks" ? [...LOOKS] : typeof c === "object" && c !== null && "looks" in c && Array.isArray(c.looks) ? c.looks.filter((l) => LOOKS.includes(l)) : null);

/** The options of the card among what a button or an action names (a mode or a look there isn't: left out). */
export const shownOf = (p: Shown): Shown =>
  Object.fromEntries(SETTABLE.filter((k) => p[k] !== undefined && (k !== "mode" || MODES.includes(p.mode!)) && (k !== "look" || LOOKS.includes(p.look!))).map((k) => [k, p[k]])) as Shown;

/** Which of a device's own choices the card still offers: the others don't count, the card's options do. */
export function offeredChoices(config: HomesliceCardConfig, saved: Shown): Shown {
  const items = itemsOf(config);
  const presets = items.filter(isPreset);
  const offers = (key: keyof Shown, value: unknown) =>
    presets.some((p) => p[key] === value) || (key === "mode" && items.some((c) => modesOf(c, config.mode)?.includes(value as Mode))) || (key === "look" && items.some((c) => looksOf(c)?.includes(value as Look)));
  return Object.fromEntries(Object.entries(saved).filter(([k, v]) => (SETTABLE as readonly string[]).includes(k) && offers(k as keyof Shown, v))) as Shown;
}
const isTool = (c: Control): c is Tool => (TOOLS as readonly unknown[]).includes(c);

export const positionOf = (g: ControlGroup): Position => (g.position && POSITIONS.includes(g.position) ? g.position : "top_left");
export const layoutOf = (g: ControlGroup): "column" | "row" | "grid" | "dropdown" =>
  g.layout && g.layout !== "auto" ? g.layout : positionOf(g) !== "below" && (g.items ?? []).every(isFloors) ? "column" : "row";

/** The columns of a grid whose longest line has so many buttons. */
export const columnsOf = (g: ControlGroup, longest: number) =>
  positionOf(g) === "below" ? Math.floor(Number(g.columns)) || longest : Math.min(Math.floor(Number(g.columns)) || 2, longest);

export const isTiles = (g: ControlGroup) => g.style === "tiles" && layoutOf(g) !== "dropdown";

/** Whether the group draws these as one bar. */
export const isJoined = (g: ControlGroup, of: "modes" | "looks" | "floors") => g.joined ?? of !== "floors";

/** The groups of a corner by line: beside each other, one that has its line to itself alone. */
export function linesOf<T extends { group: ControlGroup }>(groups: T[]): T[][] {
  const lines: T[][] = [];
  for (const g of groups) {
    const last = lines.at(-1);
    if (last && !g.group.own_line && !last[0].group.own_line) last.push(g);
    else lines.push([g]);
  }
  return lines;
}

/** Only the floors, where they are without `controls:`: on phones they are a row above the house. */
export const usualFloors = (g: ControlGroup) => positionOf(g) === "top_left" && (g.layout ?? "auto") === "auto" && !g.joined && !g.own_line && !isTiles(g) && g.items?.length === 1 && isFloors(g.items[0]);

/** The card's options as its `controls:` say: what is listed is there, and nothing else. */
export function withControls(config: HomesliceCardConfig): HomesliceCardConfig {
  if (!config.controls) return config;
  const items = config.controls.flatMap((g) => g?.items ?? []);
  const listed = (tool: Tool) => items.includes(tool);
  // (whether the roof and the labels show at first stays the card's option)
  const roof = config.roof === "hide" || config.roof === "toggle_hidden" || (!config.roof && !config.view?.roof) ? "hide" : "show";
  return {
    ...config,
    walk: listed("walk"),
    time_travel: listed("time_travel"),
    all_off: listed("all_off"),
    menu: listed("menu"),
    layers: listed("layers") ? (config.layers ?? ["energy", "heating", "heatmap", "values", "presence", "climate"]) : undefined,
    roof: listed("roof") ? (roof === "hide" ? "toggle_hidden" : "toggle") : config.roof?.startsWith("toggle") ? roof : config.roof,
    room_labels: listed("labels") ? "toggle" : config.room_labels === "toggle" ? undefined : config.room_labels,
    buttons: undefined,
  };
}

/** What in `controls:` names nothing there is. */
export const unknownControls = (config: HomesliceCardConfig): string[] =>
  itemsOf(config).flatMap((c): string[] => {
    const buttons = (buttonsOf(c) ?? []).filter((b): b is RoomSwitch => typeof b !== "object").filter((b) => !ROOM_SWITCHES.includes(b));
    if (buttons.length) return buttons.map((b) => `buttons: ${b}`);
    if (typeof c === "object" && c !== null && "modes" in c) return [c.modes].flat().filter((m) => !MODES.includes(m));
    if (typeof c === "object" && c !== null && "looks" in c) return [c.looks].flat().filter((l) => !LOOKS.includes(l));
    if (isPreset(c) && typeof c.popup === "string" && !config.popups?.[c.popup]) return [`popup: ${c.popup}`];
    return isFloors(c) || isRooms(c) || isTool(c) || isEntity(c) || isPreset(c) || c === "modes" || c === "looks" ? [] : [typeof c === "string" ? c : JSON.stringify(c)];
  });

/** The rooms it leaves out. */
export const excluded = (c: Control): string[] => (isRooms(c) && c !== "rooms" && Array.isArray(c.exclude) ? c.exclude : []);

/** The rooms `controls:` name. */
export const roomsNamed = (config: HomesliceCardConfig): string[] =>
  itemsOf(config).flatMap((c) => (isRooms(c) ? (c !== "rooms" ? [...(Array.isArray(c.rooms) ? c.rooms : []), ...excluded(c)] : []) : isPreset(c) && c.room ? [c.room] : []));

/** The card's options written as `controls:`, everything where it was (a change for the card's editor). */
export function asControls(config: HomesliceCardConfig): Partial<HomesliceCardConfig> {
  const position = config.controls_corner ?? "bottom_left";
  const layout = config.controls_direction === "vertical" ? ("column" as const) : ("row" as const);
  const on: Record<Tool, boolean> = {
    time_travel: !!config.time_travel,
    all_off: !!config.all_off,
    menu: !!config.menu,
    walk: !!config.walk,
    layers: !!config.layers?.length,
    roof: !!config.roof?.startsWith("toggle"),
    labels: config.room_labels === "toggle",
    turn: false,
  };
  const tools = (Object.keys(on) as Tool[]).filter((t) => on[t]);
  return {
    controls: [
      { items: ["floors"] },
      ...(config.interactive ? [{ position, layout, items: ["turn" as const] }] : []),
      ...(tools.length ? [{ position, layout, items: tools }] : []),
      ...(config.buttons?.length ? [{ position: "bottom_right" as const, items: config.buttons }] : []),
    ],
    ...Object.fromEntries(["walk", "time_travel", "all_off", "menu", "buttons", "controls_corner", "controls_direction"].map((k) => [k, undefined])),
  };
}

/** A plan turned clockwise, in degrees. */
export type PlanTurn = 0 | 90 | 180 | 270;

/** How far a plan of one floor, or of all floors, is turned (`plan_turn:`): one value for both, or each its own. */
export function planTurn(turn: PlanTurn | { one?: PlanTurn; all?: PlanTurn } | undefined, floors: "one" | "all"): PlanTurn {
  const degrees = Number(turn && typeof turn === "object" ? turn[floors] : turn) || 0;
  return ((((Math.round(degrees / 90) * 90) % 360) + 360) % 360) as PlanTurn;
}
