/** List-only, plain-language labels confirmed for the storefront.
 * Does not change product detail text, prices, SKUs or purchase behavior.
 */
import { herbalifeNextListBenefits } from "./miban-herbalife-next";
export type HerbalifeListBenefit = {
  label: string;
  previewLabel?: string;
  sourceUrl?: string;
};

export const herbalifeListBenefits: Record<string, HerbalifeListBenefit> = {
  ...herbalifeNextListBenefits,
  "herbalife-red-ginseng": { label: "补充维生素B3和锌", sourceUrl: "https://www.herbalife.cn/Content/Index/2388" },
  "herbalife-herbal-tea-lemon": { label: "日常草本茶饮" },
  "herbalife-aloe-nutrition": { label: "改善肠道健康", sourceUrl: "https://www.herbalife.cn/Content/Index/2428" },
  "herbalife-protein-shake-portable": { label: "补充蛋白质" },
  "herbalife-ningyouran-sleep-5in1": { label: "改善睡眠", sourceUrl: "https://www.herbalife.cn/Content/Index/2425" },
  "herbalife-youth-protein-portable": { label: "补充蛋白质和维生素", sourceUrl: "https://www.herbalife.cn/Content/Index/2188" },
  "herbalife-protein-400g": { label: "增强免疫力", sourceUrl: "https://www.herbalife.cn/Content/Index/1769" },
  "herbalife-left-carnitine-1309": { label: "缓解体力疲劳", sourceUrl: "https://www.herbalife.cn/Content/Index/357" },
  "herbalife-fiber-1330": { label: "改善便秘", sourceUrl: "https://www.herbalife.cn/Content/Index/1771" },
  "herbalife-vitamin-b-1345": { label: "补充维生素B", sourceUrl: "https://www.herbalife.cn/Content/Index/387" },
  "herbalife-probiotic-1829": { label: "改善肠道健康", sourceUrl: "https://www.herbalife.cn/Content/Index/1907" },
  "herbalife-vitamin-c-1346": { label: "补充维生素C", sourceUrl: "https://xxpl.herbalife.cn/Content/Index/713" },
  "herbalife-garden9-1229": { label: "抗氧化", sourceUrl: "https://www.herbalife.cn/Content/Index/2304" },
  "herbalife-fish-oil-l879": { label: "辅助降血脂", sourceUrl: "https://www.herbalife.cn/Content/Index/2148" },
  "herbalife-arginine-taurine-1398": { label: "缓解体力疲劳", sourceUrl: "https://xxpl.herbalife.cn/Content/Index/707" },
  "herbalife-cordyceps-1307": { label: "增强免疫力", sourceUrl: "https://www.herbalife.cn/Content/Index/382" },
  "herbalife-niacinamide-30ml": { label: "提亮肤色 改善皮肤屏障" },
  "herbalife-daycream-spf30-50ml": { label: "保湿+防晒 双效护肤" },
  "herbalife-cleanser-147ml": { label: "洗卸合一 水润不紧绷" },
};
