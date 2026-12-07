// Where a summary or card dropped in the card editor's preview sits on the card: from the
// edges nearest to it, in percent, so the place keeps its shape on a wider or narrower card.

export interface Edges {
  top?: string;
  left?: string;
  right?: string;
  bottom?: string;
}

/** The margin something dropped close to an edge snaps to, in percent. */
export const EDGE_MARGIN = 2;
/** How close (percent) counts as close to an edge. */
const SNAP = 5;

const pct = (v: number) => {
  const n = Math.max(0, Math.round(v));
  return `${n < SNAP ? EDGE_MARGIN : n}%`;
};

/**
 * The edges for a box dropped in an area: left or right by which half its middle is in,
 * top or bottom likewise, each as the gap to that edge in percent of the area.
 */
export function edgesFor(box: { x0: number; y0: number; x1: number; y1: number }, area: { width: number; height: number }): Edges {
  const { width, height } = area;
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  return {
    ...(cx < width / 2 ? { left: pct((box.x0 / width) * 100) } : { right: pct(((width - box.x1) / width) * 100) }),
    ...(cy < height / 2 ? { top: pct((box.y0 / height) * 100) } : { bottom: pct(((height - box.y1) / height) * 100) }),
  };
}

/** The same thing without any edges: below the house. */
export function withoutEdges<T extends Edges>(item: T): Omit<T, keyof Edges> {
  const { top: _t, left: _l, right: _r, bottom: _b, ...rest } = item;
  return rest;
}

/** Whether something has a place over the house (any edge given). */
export const placedOver = (item: Edges) => [item.top, item.left, item.right, item.bottom].some((v) => v !== undefined);
