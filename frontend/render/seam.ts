// How well a texture's opposite edges meet: whether a seam shows where it repeats.

export interface Seam {
  /** How different neighbouring pixels are at the edge, on average: across it, and just beside it (a line drawn along it). */
  edge: number;
  /** The same between neighbouring columns (rows) inside: 95 of 100 are below `most`. */
  most: number;
  max: number;
}

/** One pair of edges of a square picture (its RGBA pixels): left and right (`x`) or top and bottom (`y`). */
export function seam(d: Uint8ClampedArray, size: number, along: "x" | "y"): Seam {
  const at = (a: number, b: number) => (along === "x" ? b * size + a : a * size + b) * 4;
  const step = (a: number) => {
    let sum = 0;
    for (let b = 0; b < size; b++) {
      const i = at(a, b);
      // (the nearest of a few across from it: a line may cross at an angle)
      let least = Infinity;
      for (let k = -2; k <= 2; k++) {
        const j = at((a + 1) % size, (b + k + size) % size);
        least = Math.min(least, Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]));
      }
      sum += least;
    }
    return sum / size;
  };
  const inside = Array.from({ length: size - 3 }, (_, a) => step(a + 1)).sort((a, b) => a - b);
  return { edge: Math.max(step(size - 2), step(size - 1), step(0)), most: inside[Math.floor(inside.length * 0.95)], max: inside.at(-1)! };
}
