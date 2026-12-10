// Trees grown from their height, each species with its own crown: a sapling of a metre has
// a few twigs, a 15 m tree four levels of branches. The branches grow towards the crown's
// foliage (clumps on the species' outline), so the wood and the leaves always agree.
// Same frame as ../modern.ts: centred, on y = 0, within the given width, depth and height.
import type { Build } from "../modern";
import { TREE_STAGES, type TreeStage } from "../../model/seasons";
import { leafCards } from "./leafcards";
import { BROADLEAF } from "./trees/species";
import { variantOf, broadleafTree } from "./trees/broadleaf";
import { spruce, pine, cypress, CONIFER_GREENS, spruceCards, cedarCards, stonePineCards, blackPineCards, pineCards, cypressCards } from "./trees/conifers";
import { coconutPalm, datePalm, fanPalm } from "./trees/palms";

export { broadleafTree, variantOf } from "./trees/broadleaf";
export type { Broadleaf } from "./trees/species";

export const BUILDERS: Record<string, Build> = {
  tree_palm: (b, w, d, h) => {
    const variant = variantOf(b);
    const species = b.options.species ?? "coconut";
    if (species === "date") datePalm(b, w, d, h, variant);
    else if (species === "fan") fanPalm(b, w, d, h, variant);
    else coconutPalm(b, w, d, h, variant);
  },
  tree_deciduous: (b, w, d, h, _f, color) => {
    // the stage the scene works out from the date (options.season), or the one chosen; autumn colours if the finish says so
    const chosen = b.options.season as TreeStage | undefined;
    const stage: TreeStage = chosen && (TREE_STAGES as readonly string[]).includes(chosen) ? chosen : color === "autumn" ? "autumn" : "summer";
    broadleafTree(b, w, d, h, BROADLEAF[b.options.species ?? "oak"] ?? BROADLEAF.oak, stage);
  },
  tree_conifer: (b, w, d, h) => {
    const species = b.options.species ?? "spruce";
    // the newer kinds (their needles on cards only where there is a canvas; the spruce's solid shape elsewhere)
    if (["fir", "larch", "cedar", "stone_pine", "black_pine"].includes(species)) {
      // a larch turns gold in autumn and stands bare in winter, as the date (or the choice) says
      const stage = (TREE_STAGES as readonly string[]).includes(b.options.season ?? "") ? (b.options.season as TreeStage) : "summer";
      const larch = species === "larch";
      const greens = larch && (stage === "autumn" || stage === "falling") ? ["#d6a82e", "#e0b83c", "#c4922a", "#e8c654"] : larch && stage === "budding" ? ["#9cc95a", "#b5d66e", "#86b84c"] : CONIFER_GREENS[species];
      const sparse = larch && (stage === "budding" || stage === "falling");
      const shape = larch || species === "stone_pine" || species === "black_pine" ? "pine" : "needles";
      const cards = leafCards(shape, greens, sparse);
      if (!cards) return spruce(b, w, d, h);
      if (species === "cedar") cedarCards(b, w, d, h, cards);
      else if (species === "stone_pine") stonePineCards(b, w, d, h, cards);
      else if (species === "black_pine") blackPineCards(b, w, d, h, cards);
      else if (larch) spruceCards(b, w, d, h, [cards], { seed: 347, droop: [-0.05, 0.08], lift: 0.12, needle: 0.03, reach: 0.9, grown: stage === "winter" ? 0 : sparse ? 0.5 : 1 });
      // a fir: its branches level and turning up at their tips, darker and denser than a spruce
      else spruceCards(b, w, d, h, [cards, leafCards("needles", greens, false, [], 0.3, 1)!], { seed: 359, droop: [-0.06, 0.03], lift: 0.22, needle: 0.028, reach: 1.05, grown: 1, ragged: 0.14 });
      return;
    }
    // needles on leaf cards where there is a canvas, the solid shapes where there isn't
    const kind = species === "pine" ? "pine" : species === "cypress" ? "cypress" : "spruce";
    const cards = leafCards(kind === "spruce" ? "needles" : kind === "pine" ? "pine" : "scale", CONIFER_GREENS[kind]);
    if (kind === "pine") (cards ? pineCards(b, w, d, h, cards) : pine(b, w, d, h));
    else if (kind === "cypress") (cards ? cypressCards(b, w, d, h, cards) : cypress(b, w, d, h));
    // a spruce mixes three paintings of its needles, so no spray repeats
    else cards ? spruceCards(b, w, d, h, [cards, ...[1, 2].map((n) => leafCards("needles", CONIFER_GREENS.spruce, false, [], 0.3, n)!)]) : spruce(b, w, d, h);
  },
};
