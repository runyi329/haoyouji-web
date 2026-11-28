import { z } from "zod";
import { mibanD09ChannelSelectionSchema, MIBAN_D09_OPERATING_SPACE_ID } from "./miban-architecture-d09-channels";
import type { LimitedProduct } from "./miban-limited-products";

export const MIBAN_D38_ATTENTION_EXPLANATION = "“关注 +数字”表示品牌入口累计访问次数，不是关注人数或上新订阅人数；同一人多次访问可能分别计数。";
export const MIBAN_D38_SUBSCRIPTION_EXPLANATION = "主动订阅商家上新，仅接收站内消息；可随时退订。不依据浏览行为进行个性化推荐，不代表商品已开放购买。";
export const MIBAN_D38_SORTS = {
  catalog: "目录顺序（所有人相同）",
  name_asc: "商品名称升序",
  name_desc: "商品名称降序",
} as const;
export const mibanD38SearchSchema = mibanD09ChannelSelectionSchema.extend({
  keyword: z.string().trim().max(80).default(""),
  sort: z.enum(["catalog", "name_asc", "name_desc"]).default("catalog"),
}).strict();
export const mibanD38SubscriptionTargetSchema = mibanD09ChannelSelectionSchema.extend({
  productKey: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/),
}).strict();
export const mibanD38SubscriptionSchema = mibanD38SubscriptionTargetSchema.extend({
  subscribed: z.boolean(),
  requestId: z.string().uuid().transform(value => value.toLowerCase()),
}).strict();
export type MibanD38SearchInput = z.input<typeof mibanD38SearchSchema>;
export type MibanD38SubscriptionState = {
  storefront: typeof MIBAN_D09_OPERATING_SPACE_ID;
  supplierId: string;
  supplierName: string;
  subscribed: boolean;
  updatedAtMs: number | null;
};
export type MibanD38SearchResult = {
  products: LimitedProduct[];
  total: number;
  result: "results" | "empty";
  revision: string;
  channelId: string;
  sort: keyof typeof MIBAN_D38_SORTS;
  sortExplanation: string;
  personalized: false;
};
const normalized = (value: string) => value.normalize("NFKC").toLocaleLowerCase("zh-CN").replace(/\s+/g, " ").trim();
/** Pure presentation over the real public resolved catalog. Never creates products,
 * stock, prices or seller identities; search does not grant purchase permission. */
export function searchMibanD38Catalog(products: readonly LimitedProduct[], raw: MibanD38SearchInput): LimitedProduct[] {
  const input = mibanD38SearchSchema.parse(raw);
  const words = normalized(input.keyword).split(" ").filter(Boolean);
  const found = products.filter(product => {
    const text = normalized([product.card.title, product.detail.title, product.brand, product.category].join(" "));
    return words.every(word => text.includes(word));
  });
  if (input.sort === "catalog") return found;
  const collator = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });
  return found.slice().sort((a, b) => {
    const byName = collator.compare(a.card.title, b.card.title);
    return (input.sort === "name_desc" ? -byName : byName) || collator.compare(a.key, b.key);
  });
}
