import { z } from "zod";
import type { LogisticsDetails } from "./miban-logistics";

const id = z.string().regex(/^[1-9]\d{0,19}$/).refine(value => BigInt(value) <= BigInt("18446744073709551615"), "ID超限");
/** No waybill, company, phone or client identity is accepted by this read API. */
export const mibanD31AftersaleLogisticsSchema = z.object({
  orderId: id,
  caseId: id,
  direction: z.enum(["return", "replacement"]),
  supplierId: z.number().int().positive().optional(),
}).strict();
export type MibanD31AftersaleLogisticsInput = z.infer<typeof mibanD31AftersaleLogisticsSchema>;
export type MibanD31AftersaleLogistics = {
  orderId: string;
  caseId: string;
  caseVersion: number;
  direction: "return" | "replacement";
  observedAtMs: number;
  logistics: LogisticsDetails;
};
export const MIBAN_D31_SINGLE_PACKAGE_NOTICE = "首发仅支持一单一个完整包裹、一组运单，不合单、不支持部分先发或一单两箱。更正仅用于录入纠错，真实补寄请在售后案件独立出库，不覆盖原包裹。";
/** A scalar field is not sufficient: reject lists pasted into that scalar as well. */
export function mibanD31SingleWaybillError(value: string): string | undefined {
  return /^[A-Za-z0-9-]{1,64}$/.test(value.normalize("NFKC").trim())
    ? undefined
    : "首发仅允许一个文本运单号（字母、数字或连字符，最多64字符），不能填写多个号码或分包清单";
}
