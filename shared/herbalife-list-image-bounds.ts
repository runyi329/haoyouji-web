/** List-image measurements only; layout preserves natural proportions and original-color rendering. */
import { herbalifeNextListImageBounds } from "./miban-herbalife-next";
export type HerbalifeListImageBounds = { width: number; height: number; bounds: [number, number, number, number] };
/** Bounds are [left, top, width, height], including all visible packaging. */
export const herbalifeListImageBounds: Record<string, HerbalifeListImageBounds> = {
  ...herbalifeNextListImageBounds,
  "herbalife-red-ginseng": { width: 492, height: 492, bounds: [66, 36, 360, 420] },
  "herbalife-herbal-tea-lemon": { width: 800, height: 800, bounds: [177, 74, 491, 647] },
  "herbalife-aloe-nutrition": { width: 800, height: 800, bounds: [178, 73, 493, 644] },
  "herbalife-protein-shake-portable": { width: 750, height: 750, bounds: [134, 101, 511, 529] },
  "herbalife-ningyouran-sleep-5in1": { width: 800, height: 800, bounds: [38, 197, 762, 445] },
  "herbalife-youth-protein-portable": { width: 750, height: 750, bounds: [196, 108, 357, 486] },
  "herbalife-protein-400g": { width: 2048, height: 2048, bounds: [587, 163, 879, 1711] },
  "herbalife-left-carnitine-1309": { width: 750, height: 750, bounds: [234, 120, 273, 509] },
  "herbalife-fiber-1330": { width: 750, height: 750, bounds: [175, 124, 402, 499] },
  "herbalife-vitamin-b-1345": { width: 400, height: 400, bounds: [118, 36, 164, 321] },
  "herbalife-probiotic-1829": { width: 2048, height: 2048, bounds: [663, 521, 667, 1087] },
  "herbalife-vitamin-c-1346": { width: 400, height: 400, bounds: [120, 44, 160, 312] },
  "herbalife-garden9-1229": { width: 750, height: 750, bounds: [248, 116, 253, 496] },
  "herbalife-fish-oil-l879": { width: 750, height: 750, bounds: [246, 140, 252, 496] },
  "herbalife-arginine-taurine-1398": { width: 400, height: 400, bounds: [85, 57, 231, 286] },
  "herbalife-cordyceps-1307": { width: 750, height: 750, bounds: [248, 149, 244, 453] },
  "herbalife-niacinamide-30ml": { width: 750, height: 750, bounds: [248, 41, 253, 669] },
  "herbalife-daycream-spf30-50ml": { width: 750, height: 750, bounds: [260, 43, 230, 680] },
  "herbalife-cleanser-147ml": { width: 750, height: 750, bounds: [284, 34, 182, 683] },
};
