import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { prepareMibanD39OrderExportClone } from "@/components/miban-architecture-d39-image-privacy";
const fake = vi.hoisted(() => ({ captures: [] as string[], share: vi.fn(), clicked: vi.fn() }));
vi.mock("html2canvas-pro", () => ({ default: async (container: HTMLElement) => {
  fake.captures.push(container.innerHTML);
  return { toBlob: (callback: (blob: Blob) => void) => callback(new Blob(["D39 isolated pixels"], { type: "image/png" })) };
} }));
import { OrderCardImageDownload } from "d39-patched-image";
vi.mock("@/components/OrderCardImageDownload", async () => import("d39-patched-image"));
import { MibanD39OrderImageDownload } from "@/components/miban-architecture-d39-OrderImageDownload";
const fields = { receiverName: "真实样式虚构收货人", receiverPhone: "13812345678", receiverAddress: "短地址7号", userNote: "私人备注" };
let root: Root, container: HTMLDivElement, target: HTMLDivElement;
beforeEach(() => {
  document.body.innerHTML = ""; container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  target = document.createElement("div"); target.innerHTML = `<span data-d39-private="receiverName">${fields.receiverName}</span><span data-d39-private="receiverPhone">${fields.receiverPhone}</span><span data-d39-private="receiverAddress">${fields.receiverAddress}</span><span data-d39-private="userNote">${fields.userNote}</span><span>下单时间2026-11-28</span><button data-card-export-hide="true">付款按钮</button>`; document.body.append(target);
  fake.captures.length = 0; fake.share.mockReset(); fake.clicked.mockReset();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ({ measureText: (text: string) => ({ width: text.length * 5, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 2 }), scale: () => {}, fillText: () => {} }) as any);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AA==");
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(1);
  vi.spyOn(HTMLImageElement.prototype, "decode").mockResolvedValue();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(fake.clicked);
  Object.defineProperty(navigator, "share", { configurable: true, value: fake.share });
  Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: () => "blob:d39-test" });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: () => {} });
});
afterEach(async () => { await act(async () => root.unmount()); vi.restoreAllMocks(); target.remove(); container.remove(); });
async function preview(privateMode = false) {
  await act(async () => root.render(<OrderCardImageDownload targetRef={{ current: target }} orderNo="脱敏" buttonLabel="D39保存" captureFullContent downloadOnly={privateMode}
    prepareExportClone={node => prepareMibanD39OrderExportClone(node, fields, privateMode ? "private" : "share", privateMode)} />));
  await act(async () => { container.querySelector<HTMLButtonElement>("button")!.click(); await new Promise(resolve => setTimeout(resolve, 250)); });
}
describe("D39 actual screenshot component with integration patch in memory (rasterizer isolated)", () => {
  it("pre-rasterization clone always redacts full expanded card and retains time/boundary", async () => {
    await preview(); expect(fake.captures).toHaveLength(1);
    for (const secret of Object.values(fields)) expect(fake.captures[0]).not.toContain(secret);
    expect(fake.captures[0]).not.toContain("付款按钮"); expect(fake.captures[0]).toContain("下单时间2026-11-28");
    expect(target.textContent).toContain(fields.receiverAddress);
  });
  it("full private self-save downloads only and never invokes native share", async () => {
    await preview(true); expect(fake.captures).toHaveLength(1); expect(fake.captures[0]).toContain(fields.receiverAddress);
    const save = [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent?.includes("仅下载完整自存图"))!;
    expect(save).toBeTruthy(); await act(async () => save.click()); expect(fake.clicked).toHaveBeenCalledTimes(1); expect(fake.share).not.toHaveBeenCalled();
  });
  it("complete self-save requires active privacy confirmation; identity change clears selection", async () => {
    const render = (id: number) => root.render(<MibanD39OrderImageDownload privateFields={fields} targetRef={{ current: target }} orderNo="10" currentUser={{ id }} buttonLabel="分享脱敏" />);
    await act(async () => render(7));
    expect(document.body.textContent).not.toContain("生成完整自存图");
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent === "完整自存")!.click());
    expect(document.body.textContent).toContain("完整图片含收货人、电话、完整地址和备注");
    expect(fake.captures).toHaveLength(0);
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent === "我理解，仅完整自存")!.click());
    expect(document.body.textContent).toContain("生成完整自存图");
    expect(document.body.textContent).toContain("分享脱敏");
    await act(async () => render(8)); expect(document.body.textContent).not.toContain("生成完整自存图"); expect(fake.share).not.toHaveBeenCalled();
  });
});
