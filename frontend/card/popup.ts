// The card's `popups:`: what a room's panel shows (by room or area) and how it is laid out, and popups of
// one's own, which a button or an action opens.

export interface PopupOverride {
  /** A popup of one's own: its title. */
  name?: string;
  /** `extend` (default) adds the cards after the generated ones, `replace` shows only them. */
  mode?: "extend" | "replace";
  /** Home Assistant's cards; their `grid_options: { columns }` count as in its sections: 12 is a column, 24 two, `full` the whole row. */
  cards?: Record<string, unknown>[];
  /** The panel is at most this wide (px, default 1100). */
  width?: number;
  /** At most this many columns (default: as many as fit); fewer where there is less room, one on a phone. */
  columns?: number;
  /** The room's temperature under its name (default true). */
  temperature?: boolean;
}

export type PopupLayout = Pick<PopupOverride, "width" | "columns" | "temperature">;

/** An id for a popup of one's own from its name: `TV & music` is `tv_music`, one there is already gets a number. */
export function popupId(name: string, taken: string[]): string {
  const id = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "") || "popup";
  let n = 1;
  while (taken.includes(n > 1 ? `${id}_${n}` : id)) n++;
  return n > 1 ? `${id}_${n}` : id;
}

const positive = (n: unknown) => (Number(n) >= 1 ? Math.round(Number(n)) : undefined);

/** The panel's style: its width and its most columns, where they are set. */
export const popupStyle = ({ width, columns }: PopupLayout = {}) =>
  [["width", positive(width) && `${positive(width)}px`], ["columns", positive(columns)]].flatMap(([k, v]) => (v ? [`--popup-${k}:${v}`] : [])).join(";");

/**
 * The classes of a card over several columns, as its `grid_options` say (Home Assistant reads them only
 * in its sections view, where a section has 12 per column): none for one, `span-full` for as many as the panel
 * can have at its width (its padding and scrollbar take 65px, a column 260px and a gap of 8px). On a
 * narrower screen the styles make it the whole row.
 */
export function spanClasses(card: Record<string, unknown>, { width, columns }: PopupLayout = {}): string[] {
  const most = Math.min(positive(columns) ?? 4, Math.floor(((positive(width) ?? 1100) - 65 + 8) / 268), 4);
  const size = (card.grid_options as { columns?: unknown } | undefined)?.columns;
  const n = size === "full" ? Infinity : (positive(Number(size) / 12) ?? 1);
  return n === 1 ? [] : ["wide", n >= most ? "span-full" : `span-${n}`];
}
