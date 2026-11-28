import { z } from "zod";
import { chinaRegions } from "./china-regions";
import { mibanReceiverPhoneSchema } from "./miban-shipping";

/** 仅去除首尾排版空白及不可见零宽符；不猜门牌、不删除姓名/地址内有意义的空格。 */
export function normalizeD36Text(value: string): string {
  return value.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
}
const text = (label: string, max: number) => z.string().transform(normalizeD36Text).pipe(
  z.string().min(1, `请填写${label}`).max(max, `${label}过长，请核对后重新填写`)
    .refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value), `${label}包含无效控制字符`),
);
export const d36AddressIdSchema = z.string().regex(/^[1-9]\d{0,19}$/, "地址编号无效，请重新选择地址");
export const d36ReceiverNameSchema = text("收货人姓名", 50);
export const d36ReceiverAddressSchema = text("完整收货地址（省、市、必要区县及详细地址）", 500).refine(value => value.length >= 5, "请补全收货地址后再付款");
export const d36AddressFieldsSchema = z.object({
  name: d36ReceiverNameSchema,
  phone: mibanReceiverPhoneSchema,
  province: text("省级地区", 30),
  city: text("市或地区", 30),
  district: z.string().transform(normalizeD36Text).pipe(z.string().max(30, "区县名称过长")).optional().default(""),
  detail: text("详细地址（街道、楼栋、门牌号）", 200),
  label: z.string().transform(normalizeD36Text).pipe(z.string().max(20, "地址标签过长")).optional().default("家"),
  isDefault: z.boolean().optional(),
});
export type D36Address = z.output<typeof d36AddressFieldsSchema>;
export type D36Region = Pick<D36Address, "province" | "city" | "district">;
export type D36FieldErrors = Partial<Record<keyof D36Address, string>>;

/** 历史例外只能由服务端锁内原行传入；绝不是客户端可声明的豁免。 */
export function getD36RegionErrors(address: D36Region, lockedHistorical?: D36Region): D36FieldErrors {
  const province = chinaRegions.find(item => item.name === address.province);
  const city = province?.cities.find(item => item.name === address.city);
  const unchanged = lockedHistorical && ["province", "city", "district"].every(field =>
    normalizeD36Text(address[field as keyof D36Region]) === normalizeD36Text(lockedHistorical[field as keyof D36Region] ?? ""));
  if (unchanged) return {}; // 原元组可原样保留；付款仍须完整性核对，不能把缺区县当可投递。
  if (!province) return { province: "省级地区无效，请从省级地区列表重新选择" };
  if (!city) return { city: "市或地区不属于所选省份，请重新选择" };
  if (city.districts.length && !address.district) return { district: "请选择实际必要的区或县" };
  if (address.district && !city.districts.includes(address.district)) {
    return { district: city.districts.length ? "区或县不属于所选市，请重新选择" : "该市没有县级子区划，请将街道、镇或门牌填写在详细地址中" };
  }
  return {};
}
export function validateD36Address(raw: unknown, lockedHistorical?: D36Region): { success: true; address: D36Address } | { success: false; errors: D36FieldErrors; message: string } {
  const parsed = d36AddressFieldsSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: D36FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]) as keyof D36Address;
      if (!errors[field]) errors[field] = issue.message;
    }
    return { success: false, errors, message: parsed.error.issues[0]?.message ?? "请核对收货地址" };
  }
  const errors = getD36RegionErrors(parsed.data, lockedHistorical);
  const message = Object.values(errors)[0];
  return message ? { success: false, errors, message } : { success: true, address: parsed.data };
}
export function formatD36Address(address: Pick<D36Address, "province" | "city" | "district" | "detail">): string {
  return `${address.province}${address.city === address.province ? "" : address.city}${address.district} ${address.detail}`.trim();
}

/** 自由输入依当前离线区划自左向右匹配最长前缀；禁止在地址正文搜省名猜归属。 */
export function parseD36ReceiverAddress(raw: string): { success: true; region: D36Region; detail: string } | { success: false; message: string } {
  let rest = normalizeD36Text(raw);
  const province = [...chinaRegions].sort((a, b) => b.name.length - a.name.length).find(item => rest.startsWith(item.name));
  if (!province) return { success: false, message: "收货地址缺少规范省级地区，请填写完整省级名称" };
  rest = rest.slice(province.name.length).trim();
  const city = [...province.cities].sort((a, b) => b.name.length - a.name.length).find(item => rest.startsWith(item.name))
    ?? (province.cities.length === 1 && province.cities[0].name === province.name ? province.cities[0] : undefined);
  if (!city) return { success: false, message: "收货地址的市或地区缺失或不属于所选省份" };
  if (rest.startsWith(city.name)) rest = rest.slice(city.name.length).trim();
  const district = [...city.districts].sort((a, b) => b.length - a.length).find(name => rest.startsWith(name));
  if (city.districts.length && !district) return { success: false, message: "收货地址缺少实际必要的区或县，或区县不属于所选市" };
  if (district) rest = rest.slice(district.length).trim();
  if (!rest) return { success: false, message: "请填写详细地址（街道、楼栋、门牌号）" };
  return { success: true, region: { province: province.name, city: city.name, district: district ?? "" }, detail: rest };
}
export function getD36ReceiverError(name: string, phone: string, address: string): string | null {
  const result = z.object({ name: d36ReceiverNameSchema, phone: mibanReceiverPhoneSchema, address: d36ReceiverAddressSchema }).safeParse({ name, phone, address });
  if (!result.success) return result.error.issues[0]?.message ?? "请核对收货信息";
  const parsed = parseD36ReceiverAddress(result.data.address);
  return parsed.success ? null : parsed.message;
}
