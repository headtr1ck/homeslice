// For scripts/freeze.mjs: a house with every built-in piece and every choice, and one with every
// door and window, as this release writes them, kept in tests/frozen/<version>/ so later releases
// must keep opening them.
import { stringify } from "yaml";
import { MODERN_GROUPS, sizeOf, type ModernKind } from "../frontend/model/modern";
import { OPENING_COLORS, OPENING_STYLES, designsFor, headsFor } from "../frontend/model/opening-design";
import type { OpeningType } from "../frontend/model/types";

/** A piece as one line of YAML ("{ type: item, at: [2, 2], … }"). */
const line = (piece: Record<string, unknown>) => `          - ${stringify(piece, { collectionStyle: "flow", lineWidth: 0 }).trim()}`;
const round = (v: number) => Math.round(v * 100) / 100;

/** A kind as a piece, at a place, with some of its choices. */
function piece(k: ModernKind, at: [number, number], options?: Record<string, string>): Record<string, unknown> {
  return {
    type: k.type,
    at,
    model: `modern:${k.id}`,
    size: sizeOf(k, options).slice(0, 2),
    height: sizeOf(k, options)[2],
    ...(k.mount && k.mount !== "floor" ? { mount: k.mount } : {}),
    ...(options ? { options } : {}),
    ...(k.season ? { visible_during: k.season } : {}),
  };
}

export function piecesHouse(version: string): string {
  const rooms: string[] = [];
  let x = 0;
  let depth = 0;
  for (const group of MODERN_GROUPS) {
    // each kind as it comes, then once for every other value of each of its choices
    const pieces = group.kinds.flatMap((k) => [
      (at: [number, number]) => piece(k, at),
      ...Object.entries(k.options ?? {}).flatMap(([key, values]) => values.slice(1).map((value) => (at: [number, number]) => piece(k, at, { [key]: value }))),
    ]);
    const step = round(Math.max(2.4, ...group.kinds.map((k) => Math.max(k.size[0], k.size[1]) + 1.2)));
    const cols = Math.max(3, Math.ceil(Math.sqrt(pieces.length)));
    const rows = Math.ceil(pieces.length / cols);
    const [w, d] = [round(cols * step), round(rows * step)];
    rooms.push(`      - id: ${group.id}\n        rect: [${round(x)}, 0, ${w}, ${d}]\n        furniture:\n${pieces.map((make, i) => line(make([round((i % cols) * step + step / 2), round(Math.floor(i / cols) * step + step / 2)]))).join("\n")}`);
    x += w;
    depth = Math.max(depth, d);
  }
  // pieces there only sometimes: while a helper is on, on days of the year, both; a bed with many choices
  rooms.push(`      - id: conditions
        rect: [${round(x)}, 0, 9, 3]
        furniture:
          - { type: bed, at: [1.5, 1.5], model: "modern:bed", visible_when: input_boolean.guests }
          - { type: plant, at: [3.5, 1.5], model: "modern:christmas_tree", visible_during: "12-01/01-06" }
          - { type: item, at: [5.0, 1.5], model: "modern:menorah", visible_during: hanukkah, visible_when: input_boolean.decoration }
          - { type: bed, at: [7.0, 1.5], model: "modern:bed", options: { base: boxspring, headboard: tufted, top: canopy, cover: throw, linen: green } }`);
  x += 9;
  return `# Every built-in piece and every choice as ${version} writes them, and pieces shown only
# sometimes (visible_during, visible_when).
schema: 2
id: pieces
name: Pieces
outline: { rect: [0, 0, ${round(x)}, ${round(depth)}] }
levels:
  - id: ground
    rooms:
${rooms.join("\n")}
`;
}

/** Every kind of door, window, garage door and opening: as it comes, in each design, under each top, in each colour. */
export function openingsHouse(version: string): string {
  const looks = (Object.keys(OPENING_STYLES) as OpeningType[]).flatMap((type) =>
    OPENING_STYLES[type].flatMap((style) => [
      { type, style },
      ...designsFor(type, style).map((design) => ({ type, style, design })),
      ...headsFor(type, style).map((head) => ({ type, style, head })),
    ]),
  );
  const colors = OPENING_COLORS.flatMap((color) => [{ type: "door", style: "single", color }, { type: "window", style: "double", shutters: color }]);
  const all = [...looks, ...colors].map((look, i) => `      - ${stringify({ room: "hall", side: "south", at: round(i * 1.5 + 0.2), width: 1.1, ...look }, { collectionStyle: "flow", lineWidth: 0 }).trim()}`);
  const width = round(all.length * 1.5 + 0.2);
  return `# Every door and window as ${version} writes them.
schema: 2
id: openings
name: Doors and windows
outline: { rect: [0, 0, ${width}, 4] }
levels:
  - id: ground
    rooms:
      - { id: hall, rect: [0, 0, ${width}, 4] }
    openings:
${all.join("\n")}
`;
}
