// Placing the cards of a popup by hand, in the preview beside the card's editor: drag one to move it, its right
// edge to make it wider, tap it to edit it. The cards themselves do nothing meanwhile.

type Card = Record<string, unknown>;
export type Box = { left: number; top: number; right: number; bottom: number };
export interface Placing {
  /** The cards in their new order, or one with another width. */
  change: (cards: Card[]) => void;
  /** This card is worked on now: it was tapped, or moved. */
  pick: (index: number, tapped: boolean) => void;
}

/** Where a card dropped at this point goes: its new place in the list, and beside which card (for a mark there). */
export function dropAt(boxes: Box[], from: number, x: number, y: number): { to: number; at: number; side: "left" | "right" | "top" | "bottom" } | null {
  const away = (b: Box) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
  let at = -1;
  boxes.forEach((b, i) => {
    if (i !== from && (at < 0 || away(b) < away(boxes[at]))) at = i;
  });
  if (at < 0) return null;
  const b = boxes[at];
  // before or after it: left or right where cards stand beside each other, else above or below
  const beside = boxes.some((o, i) => i !== at && o.top < b.bottom - 1 && o.bottom > b.top + 1);
  const after = beside ? x > (b.left + b.right) / 2 : y > (b.top + b.bottom) / 2;
  const place = at + (after ? 1 : 0);
  return { to: place > from ? place - 1 : place, at, side: beside ? (after ? "right" : "left") : after ? "bottom" : "top" };
}

/** The card over so many of the columns there are, as Home Assistant's `grid_options` say it (12 a column; one is the usual). */
export function widened(card: Card, columns: number, most: number): Card {
  const { grid_options, ...rest } = card as { grid_options?: Card };
  const { columns: _, ...options } = grid_options ?? {};
  if (columns > 1) options.columns = columns >= most ? "full" : columns * 12;
  return Object.keys(options).length ? { ...rest, grid_options: options } : rest;
}

const EDGE = 14;
/** A finger holds a card this long to pick it up: a swipe scrolls. */
const HOLD = 250;

/** Makes the cards of this grid placeable; returns what ends it. `classes`: those a card gets for its width. */
export function placeCards(grid: HTMLElement, cards: Card[], classes: (card: Card) => string[], on: Placing): () => void {
  const end = new AbortController();
  const items = () => [...grid.children] as HTMLElement[];
  const boxes = () => items().map((x) => x.getBoundingClientRect());
  const under = (e: PointerEvent) => boxes().findIndex((b) => e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom);
  // (one column: nothing to make wider)
  const columns = () => getComputedStyle(grid).gridTemplateColumns.split(" ").length;
  const atEdge = (e: PointerEvent, i: number) => columns() > 1 && boxes()[i].right - e.clientX < EDGE;
  let drag: { id: number; from: number; x: number; y: number; wide: boolean; moved: boolean; held: boolean; at: number; finger: boolean; card?: Card; to?: number } | null = null;
  let hold = 0;
  const unmark = () => items().forEach((x) => (delete x.dataset.drop, x.classList.remove("moving")));

  grid.classList.add("placing");
  items().forEach((x) => (x.inert = true));
  const listen = (type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel" | "pointerleave", f: (e: PointerEvent) => void) => grid.addEventListener(type, f, { signal: end.signal });

  listen("pointerdown", (e) => {
    const from = under(e);
    if (from < 0 || e.button) return;
    e.preventDefault();
    grid.setPointerCapture(e.pointerId);
    const wide = atEdge(e, from);
    drag = { id: e.pointerId, from, x: e.clientX, y: e.clientY, wide, moved: false, held: wide || e.pointerType !== "touch", at: e.timeStamp, finger: !wide && e.pointerType === "touch" };
    clearTimeout(hold);
    if (!drag.held)
      hold = window.setTimeout(() => {
        if (!drag) return;
        drag.held = true;
        items()[from]?.classList.add("moving");
      }, HOLD);
  });
  listen("pointermove", (e) => {
    if (!drag) {
      const i = under(e);
      items().forEach((x, j) => x.classList.toggle("over", i === j));
      grid.style.cursor = i < 0 ? "" : atEdge(e, i) ? "ew-resize" : "grab";
      return;
    }
    if (drag.finger && !drag.moved && e.pointerId === drag.id && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= 5) {
      // a swipe or a card held, as the finger did it: on a slow tablet the timer may be up before the page hears of its first move
      if (e.timeStamp - drag.at < HOLD) {
        clearTimeout(hold);
        drag = null;
        unmark();
        return;
      }
      drag.held = true;
    }
    if (e.pointerId !== drag.id || !drag.held || (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5)) return;
    drag.moved = true;
    const item = items()[drag.from];
    if (drag.wide) {
      // as many columns as reach the pointer, shown at once
      const { left, right } = grid.getBoundingClientRect();
      const most = columns();
      const n = Math.max(1, Math.min(most, Math.round((e.clientX - item.getBoundingClientRect().left) / ((right - left) / most))));
      drag.card = widened(cards[drag.from], n, most);
      item.classList.remove("wide", "span-2", "span-3", "span-full");
      item.classList.add(...classes(drag.card));
      return;
    }
    grid.style.cursor = "grabbing";
    unmark();
    item.classList.add("moving");
    const drop = dropAt(boxes(), drag.from, e.clientX, e.clientY);
    drag.to = drop?.to;
    if (drop && drop.to !== drag.from) items()[drop.at].dataset.drop = drop.side;
  });
  listen("pointerup", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    clearTimeout(hold);
    const { from, card, to = from, moved } = drag;
    drag = null;
    unmark();
    const next = [...cards];
    if (card) next[from] = card;
    else if (moved && to !== from) {
      next.splice(to, 0, ...next.splice(from, 1));
      // (there at once: the popup is made anew only when the change is back)
      const item = items()[from];
      item.remove();
      grid.insertBefore(item, grid.children[to] ?? null);
    }
    const changed = JSON.stringify(next) !== JSON.stringify(cards);
    cards = next;
    if (changed) on.change(next);
    on.pick(card || !moved ? from : to, !moved);
  });
  listen("pointercancel", () => {
    clearTimeout(hold);
    if (drag?.card) {
      const item = items()[drag.from];
      item.classList.remove("wide", "span-2", "span-3", "span-full");
      item.classList.add(...classes(cards[drag.from]));
    }
    drag = null;
    unmark();
  });
  // (the page stays where it is while a finger has a card)
  grid.addEventListener("touchmove", (e) => drag?.held && e.preventDefault(), { signal: end.signal, passive: false });
  grid.addEventListener("contextmenu", (e) => e.preventDefault(), { signal: end.signal });
  listen("pointerleave", () => !drag && items().forEach((x) => x.classList.remove("over")));
  return () => {
    clearTimeout(hold);
    end.abort();
  };
}
