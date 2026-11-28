export type MibanD39PrivateFields = { receiverName: string; receiverPhone: string; receiverAddress: string; userNote: string };
export type MibanD39ImageMode = "share" | "private";
const placeholders: Record<string, string> = {
  receiverName: "收货人已脱敏", receiverPhone: "电话已脱敏", receiverAddress: "地址已脱敏", userNote: "备注已隐藏",
  ordererName: "下单人已脱敏", orderNo: "订单编号已脱敏",
};
/** Applied only to an off-screen clone AFTER computed style copying, BEFORE rasterizing.
 * No tail-of-address masking: short addresses/phones and arbitrary notes remain private.
 * Keep original avatar/product imagery, widths, colours and order-time boundary. */
export function prepareMibanD39OrderExportClone(root: HTMLElement, fields: MibanD39PrivateFields, mode: MibanD39ImageMode, confirmed = false): void {
  if (mode === "private" && !confirmed) throw new Error("完整自存必须主动选择并确认隐私风险");
  if (!root.querySelector('[data-d39-private="receiverAddress"]') || !root.querySelector('[data-d39-private="receiverName"]')) throw new Error("订单截图隐私标记缺失，已阻止导出");
  for (const node of Array.from(root.querySelectorAll<HTMLElement>("[data-d39-private]"))) {
    const field = node.getAttribute("data-d39-private") ?? "";
    const full = fields[field as keyof MibanD39PrivateFields];
    node.replaceChildren(document.createTextNode(mode === "private" && typeof full === "string" ? full : mode === "private" ? node.textContent ?? "" : placeholders[field] ?? "私密信息已隐藏"));
    for (const name of ["title", "aria-label", "data-full-value", "data-d39-private"]) node.removeAttribute(name);
  }
  root.querySelectorAll("[data-d39-export-exclude]").forEach(node => node.remove());
  root.removeAttribute("data-personal-order-id");
}
