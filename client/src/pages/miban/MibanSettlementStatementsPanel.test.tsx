import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const fake = vi.hoisted(() => ({
  identity: {
    isSuccess: true,
    isFetching: false,
    data: { id: 10, role: "parent" },
    error: undefined as Error | undefined,
  },
  detail: null as any,
  list: null as any,
  query: vi.fn(),
  mutate: vi.fn(),
  fetch: vi.fn(),
  refetch: vi.fn(),
  mode: "supplier",
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    auth: { me: { useQuery: () => fake.identity } },
    useUtils: () => ({
      mibanSettlementStatements: {
        adminPreview: { fetch: fake.fetch },
        adminExport: { fetch: fake.fetch },
        myExport: { fetch: fake.fetch },
      },
    }),
    mibanSettlementStatements: {
      adminList: {
        useQuery: (_i: any, o: any) => {
          if (o.enabled) fake.query("adminList");
          return fake.list;
        },
      },
      myList: {
        useQuery: (_i: any, o: any) => {
          if (o.enabled) fake.query("myList");
          return fake.list;
        },
      },
      adminDetail: {
        useQuery: (_i: any, o: any) => {
          if (o.enabled) fake.query("adminDetail");
          return fake.detail;
        },
      },
      myDetail: {
        useQuery: (_i: any, o: any) => {
          if (o.enabled) fake.query("myDetail");
          return fake.detail;
        },
      },
      adminGenerate: { useMutation: () => ({ mutateAsync: fake.mutate }) },
      adminCommand: { useMutation: () => ({ mutateAsync: fake.mutate }) },
      myCommand: { useMutation: () => ({ mutateAsync: fake.mutate }) },
      adminRevise: { useMutation: () => ({ mutateAsync: fake.mutate }) },
    },
  },
}));
import { trpc } from "@/lib/trpc";
import Panel from "./MibanSettlementStatementsPanel";
const HASH = "a".repeat(64),
  ID = "9007199254740993";
const dto = () => ({
  id: ID,
  supplierId: 1,
  startAt: 1,
  endAt: 2,
  asOf: 3,
  revision: 1,
  version: 1,
  contentHash: HASH,
  sourceCurrent: true,
  status: "awaiting_confirmation",
  platformConfirmedBy: null,
  supplierConfirmedBy: null,
  openDispute: false,
  readOnly: false,
  label: "非付款凭证",
  events: [],
  lines: [
    {
      orderId: "100",
      orderNo: "B_SYNTHETIC",
      classification: "reconcilable",
      reviewReasons: [],
      recoveryAssets: [],
      assets: [
        {
          assetCode: "CNY",
          received: "9007199254740993.123456789012345678",
          refunded: "0",
          fee: "0",
          payable: "0.000000000000000001",
        },
      ],
    },
  ],
  totals: [
    {
      assetCode: "CNY",
      classification: "reconcilable",
      received: "9007199254740993.123456789012345678",
      refunded: "0",
      fee: "0",
      payable: "0.000000000000000001",
      unknownRefundedCount: 0,
      unknownFeeCount: 0,
      unknownPayableCount: 0,
    },
  ],
});
let host: HTMLDivElement, root: Root;
async function render(extra: Record<string, unknown> = {}) {
  await act(async () =>
    root.render(
      <Panel
        mode="supplier"
        ready
        actorId={10}
        supplierId={1}
        readOnly={false}
        {...extra}
      />
    )
  );
}
async function click(text: string) {
  await act(async () => {
    const b = Array.from(host.querySelectorAll("button")).find(
      x => x.textContent === text
    );
    if (!b) throw new Error("button missing " + text);
    b.click();
  });
}
async function input(label: string, value: string) {
  await act(async () => {
    const e = host.querySelector(`[aria-label="${label}"]`) as
      | HTMLInputElement
      | HTMLTextAreaElement;
    const proto =
      e.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(e, value);
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function select() {
  await click(ID + " · 修订 1");
}
async function draft() {
  await input("证据引用", "B证明");
  await input("核对说明", "B待保留说明");
}
beforeEach(() => {
  const worklist = () => ({ data: { revision: fake.detail.data.revision, version: fake.detail.data.version, contentHash: fake.detail.data.contentHash, items: [] }, error: fake.detail.error, isFetching: fake.detail.isFetching, refetch: vi.fn(async () => ({})) });
  Object.assign(trpc.mibanSettlementStatements, { adminWorklist: { useQuery: worklist }, myWorklist: { useQuery: worklist } });
  const proofs = () => ({ data: { items: [], sourceCurrent: fake.detail.data.sourceCurrent }, error: fake.detail.error, isFetching: fake.detail.isFetching, refetch: vi.fn(async () => ({})) });
  const proofMutation = () => ({ isPending: false, mutateAsync: vi.fn(async () => { throw new Error("外付凭证写入未设定I/O回执"); }) });
  Object.assign(trpc, { mibanArchitectureD24: { adminList: { useQuery: proofs }, myList: { useQuery: proofs }, adminPrepare: { useMutation: proofMutation }, adminRegister: { useMutation: proofMutation }, adminReview: { useMutation: proofMutation }, myConfirmMaterials: { useMutation: proofMutation }, adminApply: { useMutation: proofMutation } } });
  fake.identity = {
    isSuccess: true,
    isFetching: false,
    data: { id: 10, role: "parent" },
    error: undefined,
  };
  fake.query.mockReset();
  fake.mutate.mockReset().mockResolvedValue(dto());
  fake.fetch.mockReset();
  fake.refetch
    .mockReset()
    .mockImplementation(async () => ({
      data: fake.detail.data,
      error: undefined,
    }));
  fake.detail = {
    data: dto(),
    error: undefined,
    isFetching: false,
    refetch: fake.refetch,
  };
  fake.list = {
    data: { items: [{ id: ID, revision: 1, supplierId: 1 }], nextCursor: null },
    error: undefined,
    isFetching: false,
    refetch: fake.refetch,
  };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
describe("B真实组件scope与命令DOM", () => {
  it("未ready不调用私有接口", async () => {
    await render({ ready: false });
    expect(fake.query).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain("B_SYNTHETIC");
  });
  it("商家只请求my端点不代平台", async () => {
    await render();
    await select();
    expect(fake.query).toHaveBeenCalledWith("myList");
    expect(fake.query).toHaveBeenCalledWith("myDetail");
    expect(fake.query).not.toHaveBeenCalledWith("adminList");
    expect(host.textContent).not.toContain("平台确认此修订");
  });
  it("18位原币精度显示，无浮点转换", async () => {
    await render();
    await select();
    expect(host.textContent).toContain("9007199254740993.123456789012345678");
    expect(host.textContent).toContain("0.000000000000000001");
  });
  it("readOnly有真实详情但无确认动作", async () => {
    await render({ readOnly: true });
    await select();
    expect(host.textContent).toContain("只读预览");
    expect(host.textContent).not.toContain("商家确认此修订");
    expect(host.textContent).toContain("导出冻结对账单");
  });
  it("同步双击仅提交一次UUID", async () => {
    let done: (v: any) => void = () => {};
    fake.mutate.mockImplementation(
      () =>
        new Promise(r => {
          done = r;
        })
    );
    await render();
    await select();
    await draft();
    const b = Array.from(host.querySelectorAll("button")).find(
      x => x.textContent === "商家确认此修订"
    )!;
    await act(async () => {
      b.click();
      b.click();
    });
    expect(fake.mutate).toHaveBeenCalledTimes(1);
    expect(fake.mutate.mock.calls[0][0].requestId).toMatch(/^[a-f0-9-]{36}$/);
    await act(async () => done(dto()));
  });
  it("普通失败同输入重试保留UUID，不假成功", async () => {
    fake.mutate.mockRejectedValueOnce(new Error("SQL失败"));
    await render();
    await select();
    await draft();
    await click("商家确认此修订");
    const first = fake.mutate.mock.calls[0][0].requestId;
    expect(host.textContent).toContain("SQL失败");
    expect(host.textContent).not.toContain("对账操作已保存");
    await click("商家确认此修订");
    expect(fake.mutate.mock.calls[1][0].requestId).toBe(first);
  });
  it("冲突保输入且阻断自动覆盖，刷新新UUID", async () => {
    fake.mutate.mockRejectedValueOnce(
      Object.assign(new Error("版本冲突"), { data: { code: "CONFLICT" } })
    );
    await render();
    await select();
    await draft();
    await click("商家确认此修订");
    expect(
      (host.querySelector('[aria-label="核对说明"]') as HTMLTextAreaElement)
        .value
    ).toBe("B待保留说明");
    const first = fake.mutate.mock.calls[0][0].requestId;
    await click("商家确认此修订");
    expect(fake.mutate).toHaveBeenCalledTimes(1);
    fake.detail.data = { ...dto(), version: 2 };
    await click("刷新（保留输入）");
    await click("商家确认此修订");
    expect(fake.mutate.mock.calls[1][0].requestId).not.toBe(first);
  });
  it("本人变化立即清屏丢失草稿", async () => {
    await render();
    await select();
    await draft();
    await render({ actorId: 20 });
    expect(host.textContent).not.toContain("B_SYNTHETIC");
    expect(host.querySelector('[aria-label="核对说明"]')).toBeNull();
  });
  it("supplier变化卸载旧详情不显示错scope", async () => {
    await render();
    await select();
    await render({ supplierId: 2 });
    expect(host.textContent).not.toContain("B_SYNTHETIC");
    expect(host.querySelector('[aria-label="核对说明"]')).toBeNull();
  });
  it("身份正在刷新不展示缓存", async () => {
    await render();
    await select();
    fake.identity.isFetching = true;
    await render();
    expect(host.textContent).not.toContain("B_SYNTHETIC");
  });
  it("query撤权缓存也立即清屏", async () => {
    await render();
    await select();
    fake.detail.error = Object.assign(new Error("FORBIDDEN"), {
      data: { code: "FORBIDDEN" },
    });
    await render();
    expect(host.textContent).toContain("清屏");
    expect(host.textContent).not.toContain("B_SYNTHETIC");
  });
  it("身份变更后晚到mutation不显示成功", async () => {
    let done: (v: any) => void = () => {};
    fake.mutate.mockImplementation(
      () =>
        new Promise(r => {
          done = r;
        })
    );
    await render();
    await select();
    await draft();
    await click("商家确认此修订");
    await render({ actorId: 20 });
    await act(async () => done(dto()));
    expect(host.textContent).not.toContain("对账操作已保存");
  });
  it("导出失败不下载旧缓存", async () => {
    fake.fetch.mockRejectedValue(new Error("导出SQL失败"));
    await render();
    await select();
    await click("导出冻结对账单");
    expect(host.textContent).toContain("导出SQL失败");
    expect(fake.fetch).toHaveBeenCalledTimes(1);
  });
  it("身份变更后导出晚到不创建下载", async () => {
    let done: (v: any) => void = () => {};
    fake.fetch.mockImplementation(
      () =>
        new Promise(r => {
          done = r;
        })
    );
    const download = vi.spyOn(URL, "createObjectURL");
    await render();
    await select();
    const button = Array.from(host.querySelectorAll("button")).find(
      b => b.textContent === "导出冻结对账单"
    )!;
    await act(async () => {
      button.click();
    });
    await render({ actorId: 20 });
    await act(async () => done({ csv: "B_FACTORY", filename: "B.csv" }));
    expect(download).not.toHaveBeenCalled();
    download.mockRestore();
  });
  it("unknown与零不同，源变化不显示对齐", async () => {
    fake.detail.data = {
      ...dto(),
      status: "source_changed",
      sourceCurrent: false,
      totals: [{ ...dto().totals[0], payable: null, unknownPayableCount: 1 }],
    };
    await render();
    await select();
    expect(host.textContent).toContain("旧确认已失效");
    expect(host.textContent).toContain("理论净应结 待核对");
    expect(host.textContent).toContain("含缺证金额");
  });
  it("平台明确日期，无默认周期", async () => {
    fake.identity.data = { id: 10, role: "super_admin" };
    await render({ mode: "platform" });
    expect(
      (host.querySelector('[aria-label="北京开始日期"]') as HTMLInputElement)
        .value
    ).toBe("");
    expect(
      (host.querySelector('[aria-label="北京结束日期"]') as HTMLInputElement)
        .value
    ).toBe("");
    expect(fake.query).toHaveBeenCalledWith("adminList");
  });
  it.each([360, 390, 1280])("%spx DOM输入16px触控44px且无宽表", async width => {
    window.innerWidth = width;
    await render();
    await select();
    for (const e of Array.from(host.querySelectorAll("input,textarea")))
      expect(e.className).toContain("text-[16px]");
    for (const e of Array.from(host.querySelectorAll("button")))
      expect(e.className).toContain("min-h-11");
    expect(host.querySelector("table")).toBeNull();
    expect(host.querySelector("section")!.className).toContain("min-w-0");
  });
});
