// The card's `controls:`: its buttons in groups, each in a corner, as a row, a column or a list
// that opens. Without it, the card's own options (`walk`, `all_off`, `buttons`…) put them where they
// have always been.

import type { HomesliceCardConfig, ShortcutButton } from "./homeslice-card";

export const TOOLS = ["all_off", "menu", "walk", "time_travel", "layers", "roof", "labels", "turn"] as const;
export type Tool = (typeof TOOLS)[number];
export const CORNERS = ["top_left", "top_right", "bottom_left", "bottom_right"] as const;
export type Corner = (typeof CORNERS)[number];
export const LAYOUTS = ["auto", "column", "row", "dropdown"] as const;

/** One thing in a group: every floor or only these (`overview`: the whole house), a tool, or an entity's button. */
export type Control = "floors" | Tool | { floors: string[] } | ShortcutButton;

export interface ControlGroup {
  /** Default `top_left`. Groups in one corner are beside or above each other, the first nearest the corner. */
  corner?: Corner;
  /** `row`, `column` or `dropdown` (one button that opens the list). Default (`auto`): floors in a column, the rest in a row. */
  layout?: (typeof LAYOUTS)[number];
  /** What a dropdown's button says when it has no floors to name: a text, an icon. */
  name?: string;
  icon?: string;
  items: Control[];
}

export const isEntity = (c: Control): c is ShortcutButton => typeof c === "object" && c !== null && "entity" in c;
export const isFloors = (c: Control): c is "floors" | { floors: string[] } => c === "floors" || (typeof c === "object" && c !== null && "floors" in c);
const isTool = (c: Control): c is Tool => (TOOLS as readonly unknown[]).includes(c);

export const cornerOf = (g: ControlGroup): Corner => (g.corner && CORNERS.includes(g.corner) ? g.corner : "top_left");
export const layoutOf = (g: ControlGroup): "column" | "row" | "dropdown" =>
  g.layout && g.layout !== "auto" ? g.layout : (g.items ?? []).every(isFloors) ? "column" : "row";

/** Only the floors, where they are without `controls:`: on phones they are a row above the house. */
export const usualFloors = (g: ControlGroup) => cornerOf(g) === "top_left" && (g.layout ?? "auto") === "auto" && g.items?.length === 1 && isFloors(g.items[0]);

/** The card's options as its `controls:` say: what is listed is there, and nothing else. */
export function withControls(config: HomesliceCardConfig): HomesliceCardConfig {
  if (!config.controls) return config;
  const items = config.controls.flatMap((g) => g?.items ?? []);
  const has = (tool: Tool) => items.includes(tool);
  // (whether the roof and the labels show at first stays the card's option)
  const roof = config.roof === "hide" || config.roof === "toggle_hidden" || (!config.roof && !config.view?.roof) ? "hide" : "show";
  return {
    ...config,
    walk: has("walk"),
    time_travel: has("time_travel"),
    all_off: has("all_off"),
    menu: has("menu"),
    layers: has("layers") ? (config.layers ?? ["energy", "heating", "heatmap", "values", "presence", "climate"]) : undefined,
    roof: has("roof") ? (roof === "hide" ? "toggle_hidden" : "toggle") : config.roof?.startsWith("toggle") ? roof : config.roof,
    room_labels: has("labels") ? "toggle" : config.room_labels === "toggle" ? undefined : config.room_labels,
    buttons: undefined,
  };
}

/** What in `controls:` names nothing there is. */
export const unknownControls = (config: HomesliceCardConfig): string[] =>
  (config.controls ?? []).flatMap((g) => (g?.items ?? []).filter((c) => !isFloors(c) && !isTool(c) && !isEntity(c)).map((c) => (typeof c === "string" ? c : JSON.stringify(c))));

/** The card's options written as `controls:`, everything where it was (a change for the card's editor). */
export function asControls(config: HomesliceCardConfig): Partial<HomesliceCardConfig> {
  const corner = config.controls_corner ?? "bottom_left";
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
      ...(config.interactive ? [{ corner, layout, items: ["turn" as const] }] : []),
      ...(tools.length ? [{ corner, layout, items: tools }] : []),
      ...(config.buttons?.length ? [{ corner: "bottom_right" as const, items: config.buttons }] : []),
    ],
    ...Object.fromEntries(["walk", "time_travel", "all_off", "menu", "buttons", "controls_corner", "controls_direction"].map((k) => [k, undefined])),
  };
}
