import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act, useId, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";
import * as icons from "lucide-react";
import * as regions from "../pages/miban/regionData";
import * as shipping from "../../../shared/miban-shipping";
import { D37Dialog, D37LiveStatus } from "./miban-architecture-d37-accessibility";

const require = createRequire(import.meta.url);
const patchPath = "/home/ubuntu/miban-platform-architecture-implementation-20261128/D37-integration.patch";
const repoRoot = path.resolve(import.meta.dirname, "../../..");
/** Apply exact patch context in memory only. No legacy source or assertions are written. */
function patchedCandidates() {
  const lines = readFileSync(patchPath, "utf8").split("\n");
  const output = new Map<string, string>();
  let index = 0;
  while (index < lines.length) {
    if (!lines[index].startsWith("--- a/")) { index++; continue; }
    const file = lines[index++].slice(6);
    expect(lines[index++]).toBe(`+++ b/${file}`);
    const original = readFileSync(path.join(repoRoot, file), "utf8").split("\n");
    const next: string[] = []; let cursor = 0;
    while (index < lines.length && !lines[index].startsWith("--- a/")) {
      const header = lines[index++].match(/^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/);
      if (!header) continue;
      const start = Number(header[1]) - 1;
      next.push(...original.slice(cursor, start)); cursor = start;
      while (index < lines.length && /^[ +\-]/.test(lines[index]) && !lines[index].startsWith("--- a/")) {
        const line = lines[index++];
        if (line[0] !== "+") { expect(original[cursor], `${file}:${cursor + 1} exact context`).toBe(line.slice(1)); cursor++; }
        if (line[0] !== "-") next.push(line.slice(1));
      }
    }
    next.push(...original.slice(cursor)); output.set(file, next.join("\n"));
  }
  return output;
}
let container: HTMLDivElement, root: Root;
async function render(node: ReactNode) { await act(async () => { root.render(node); await new Promise(resolve => setTimeout(resolve, 10)); }); }
async function click(element: Element) { await act(async () => { element.dispatchEvent(new MouseEvent("click", { bubbles: true })); await new Promise(resolve => setTimeout(resolve, 10)); }); }
async function escape() {
  await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  // FocusScope deliberately restores focus in a zero-delay callback after the unmount commit.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
}
beforeEach(() => { container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
afterEach(async () => { await act(async () => { root.unmount(); await new Promise(resolve => setTimeout(resolve, 10)); }); container.remove(); });

function Harness({ busy = false }: { busy?: boolean }) {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>修改地址入口</button><D37Dialog open={open} onClose={() => setOpen(false)} title="修改收货地址" description="核对后确认" busy={busy}><label htmlFor="d37-test-name">姓名</label><input id="d37-test-name" /><button onClick={() => setOpen(false)} disabled={busy}>确认</button></D37Dialog></>;
}

function loadPatchedAddressComponents() {
  const source = patchedCandidates().get("client/src/pages/miban/AddressBook.tsx")!;
  const ast = ts.createSourceFile("AddressBook.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const names = new Set(["AddressForm", "AddressCard", "AddressFormProps", "QUICK_LABELS", "LABEL_ICON"]);
  const statements = ast.statements.filter(node => {
    if (ts.isFunctionDeclaration(node) || ts.isInterfaceDeclaration(node)) return node.name && names.has(node.name.text);
    if (ts.isVariableStatement(node)) return node.declarationList.declarations.some(declaration => names.has(declaration.name.getText(ast)));
    return false;
  }).map(node => node.getText(ast)).join("\n");
  const compiled = ts.transpileModule(`const {useState,useId,D37LiveStatus,toast,Check,Plus,Pencil,Trash2,ChevronRight,provinces,getCities,getDistricts,withCurrentRegionOption,normalizeMibanReceiverPhone,getMibanReceiverPhoneError}=deps;\n${statements}\nexport {AddressForm,AddressCard};`, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports: { AddressCard?: React.ComponentType<any>; AddressForm?: React.ComponentType<any> } = {};
  new Function("require", "exports", "deps", compiled)(require, exports, { useState, useId, D37LiveStatus, toast: { error: vi.fn() }, ...icons, ...regions, ...shipping });
  return exports as Required<typeof exports>;
}

describe("D37 standalone real Radix dialog and status", () => {
  it("dialog is named/described, moves focus inside, hides background and returns to actual opener on Escape", async () => {
    await render(<Harness />); const opener = container.querySelector("button")!; opener.focus(); await click(opener);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog).not.toBeNull(); expect(dialog.getAttribute("aria-labelledby")).toBeTruthy(); expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true); expect(container.getAttribute("aria-hidden")).toBe("true");
    await escape(); expect(document.querySelector('[role="dialog"]')).toBeNull(); expect(document.activeElement).toBe(opener);
  });
  it("focus trap prevents focus escaping and busy submission blocks Escape", async () => {
    await render(<Harness busy />); const opener = container.querySelector("button")!; opener.focus(); await click(opener);
    const dialog = document.querySelector('[role="dialog"]')!; await act(async () => opener.focus());
    expect(dialog.contains(document.activeElement)).toBe(true); await escape(); expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(dialog.getAttribute("aria-busy")).toBe("true"); expect((dialog.querySelector('[aria-label="关闭修改收货地址"]') as HTMLButtonElement).disabled).toBe(true);
  });
  it("close button returns focus to the explicit opener retained before asynchronous image generation", async () => {
    const opener = document.createElement("button"); opener.textContent = "保存图片入口"; document.body.appendChild(opener);
    const close = vi.fn();
    await render(<D37Dialog open title="图片预览" description="原图片预览" onClose={close} returnFocusRef={{ current: opener }}><button>保存</button></D37Dialog>);
    await click(document.querySelector('[aria-label="关闭图片预览"]')!); expect(close).toHaveBeenCalledTimes(1);
    await render(<D37Dialog open={false} title="图片预览" description="原图片预览" onClose={close} returnFocusRef={{ current: opener }}><button>保存</button></D37Dialog>);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    expect(document.activeElement).toBe(opener); opener.remove();
  });
  it("polite atomic status changes without moving keyboard focus", async () => {
    await render(<><input /><D37LiveStatus>提交中</D37LiveStatus></>); const input = container.querySelector("input")!; input.focus();
    await render(<><input /><D37LiveStatus>已保存</D37LiveStatus></>);
    expect(container.querySelector('[role="status"]')?.textContent).toBe("已保存"); expect(container.querySelector('[role="status"]')?.getAttribute("aria-live")).toBe("polite"); expect(container.querySelector('[role="status"]')?.getAttribute("aria-atomic")).toBe("true"); expect(document.activeElement).toBe(input);
  });
});

describe("D37 exact integration candidates — no RPC/DB or legacy file writes", () => {
  it("all five file patches match exact existing context and parse as TSX", () => {
    const candidates = patchedCandidates(); expect(candidates.size).toBe(5);
    for (const [fileName, source] of candidates) {
      const result = ts.transpileModule(source, { fileName, reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } });
      expect(result.diagnostics?.filter(item => item.category === ts.DiagnosticCategory.Error), fileName).toEqual([]);
    }
  });
  it("selectable address has native selection button and separate edit button, not nested clickable controls", async () => {
    const { AddressCard } = loadPatchedAddressComponents(); const onSelect = vi.fn(), onEdit = vi.fn(); const addr = { id: "9007199254740993", name: "本人", phone: "13800138000", label: "家", province: "北京市", city: "北京市", district: "朝阳区", detail: "测试门牌", is_default: 1 };
    await render(<AddressCard addr={addr} selectable onSelect={onSelect} onEdit={onEdit} />);
    expect(container.querySelectorAll("button")).toHaveLength(2); expect(container.querySelector("button button")).toBeNull();
    await click(container.querySelector("button")!); expect(onSelect).toHaveBeenCalledWith(addr); expect(onEdit).not.toHaveBeenCalled();
    await click(container.querySelectorAll("button")[1]); expect(onEdit).toHaveBeenCalledTimes(1); expect(onSelect).toHaveBeenCalledTimes(1);
  });
  it("nonselectable address still retains independent management actions without selection button", async () => {
    const { AddressCard } = loadPatchedAddressComponents(); await render(<AddressCard addr={{ name: "本人", label: "家", is_default: 0 }} />);
    expect(container.querySelectorAll("button")).toHaveLength(3); expect(container.querySelector("button button")).toBeNull();
  });
  it("real address form associates every input and region select with label, even municipality variant", async () => {
    const { AddressForm } = loadPatchedAddressComponents();
    for (const province of ["", "北京市"]) {
      await render(<AddressForm key={province} initial={{ province, label: "仓库" }} onSave={() => {}} onCancel={() => {}} />);
      for (const input of container.querySelectorAll("input,select")) {
        expect(input.id).toBeTruthy(); expect([...container.querySelectorAll("label")].some(label => label.htmlFor === input.id)).toBe(true);
      }
      expect(container.querySelector('input[type="tel"]')?.getAttribute("inputmode")).toBe("tel");
    }
  });
  it("real invalid phone produces field-linked error and never saves", async () => {
    const { AddressForm } = loadPatchedAddressComponents(); const onSave = vi.fn();
    await render(<AddressForm initial={{ name: "本人", phone: "123", province: "北京市", detail: "测试门牌" }} onSave={onSave} onCancel={() => {}} />);
    await click([...container.querySelectorAll("button")].find(button => button.textContent === "保存地址")!);
    expect(onSave).not.toHaveBeenCalled(); const phone = container.querySelector('input[type="tel"]')!; expect(phone.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(phone.getAttribute("aria-describedby")!)).not.toBeNull();
  });
  it("MyOrders candidate has labelled edit fields, standard busy modal, live results and arrow-key tabs", () => {
    const source = patchedCandidates().get("client/src/pages/miban/MyOrders.tsx")!;
    for (const field of ["name", "phone", "address"]) { expect(source).toContain(`htmlFor="d37-order-edit-${field}"`); expect(source).toContain(`id="d37-order-edit-${field}"`); }
    expect(source).toContain('<D37Dialog open title="修改收货地址"'); expect(source).toContain('busy={updateAddressMutation.isPending}'); expect(source).toContain('role="tabpanel"'); expect(source).toContain('"ArrowRight", "ArrowLeft", "Home", "End"'); expect(source).toContain('<D37LiveStatus>{announcement ||');
  });
  it("Home native rice cards disable skeleton and both legacy drawers use standard modal, preserving original image source code", () => {
    const source = patchedCandidates().get("client/src/pages/miban/Home.tsx")!;
    expect(source).toContain('disabled={!rice.name}'); expect(source).toContain('aria-haspopup="dialog"'); expect(source).toContain('title={`${rice.name}营养资料`}'); expect(source).toContain('title="我的配方"'); expect(source).toContain('src={labImg}'); expect(source).toContain('href={cosImg(rice.img, 160)}');
    expect(source).not.toContain('onClick={(e) => e.stopPropagation()}');
  });
  it("save image candidate reuses same capture/save functions and revokes URL while wrapping preview in focus-restoring modal", () => {
    const source = patchedCandidates().get("client/src/components/OrderCardImageDownload.tsx")!;
    expect(source).toContain('<D37Dialog open returnFocusRef={previewOpenerRef}'); expect(source).toContain('busy={saving}'); expect(source).not.toContain('createPortal('); expect(source).toContain('shareOrDownloadImage(preview.blob, preview.filename)'); expect(source).toContain('URL.revokeObjectURL(current.url)'); expect(source).toContain('<D37LiveStatus>{generating');
  });
  it("encyclopedia returns to Miban homepage and scoped stylesheet sets 16px controls/44px targets/visible focus only", () => {
    const source = patchedCandidates().get("client/src/pages/miban/RiceEncyclopedia.tsx")!;
    expect(source).toContain('href="/p/proj_hzxm2t"'); expect(source).toContain('aria-label="返回米伴首页"'); expect(source).toContain('htmlFor="d37-rice-search"');
    const css = readFileSync(path.join(import.meta.dirname, "miban-architecture-d37-accessibility.css"), "utf8"); expect(css).toContain("font-size: 16px !important"); expect(css).toContain("min-height: 44px"); expect(css).toContain("outline: 2px solid #c24f00"); expect(css).toContain("prefers-reduced-motion");
  });
});
