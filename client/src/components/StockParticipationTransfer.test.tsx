import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { FormEvent, ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as instruments from "@shared/portfolio-instruments";
import * as percentageHelpers from "@shared/stock-transfer-percentage";
import * as recipientSummaryHelpers from "@shared/stock-transfer-recipient-summary";
import type { StockTransferRecipientHolding } from "@shared/stock-transfer-recipient-summary";
import type {
  StockTransferHistory,
  StockTransferInput,
  StockTransferPreview,
  StockTransferRecord,
} from "@shared/stock-participation-transfer";

// 与仓库现有静态 React 元素测试一致；不安装 DOM，不连接真实服务。
// hook slot 模拟保留状态、ref、effect cleanup，直接驱动真实组件的事件处理器。
const hooks = vi.hoisted(() => ({
  slots: [] as unknown[],
  cursor: 0,
  dirty: false,
  effects: [] as {
    index: number;
    callback: () => void | (() => void);
    deps?: readonly unknown[];
  }[],
}));
interface EffectSlot {
  deps?: readonly unknown[];
  cleanup?: () => void;
}
vi.mock("react", async importOriginal => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useId: () => "offline-stock-transfer",
    useState: <T,>(initial: T | (() => T)) => {
      const index = hooks.cursor++;
      if (!(index in hooks.slots))
        hooks.slots[index] =
          typeof initial === "function" ? (initial as () => T)() : initial;
      return [
        hooks.slots[index] as T,
        (next: T | ((previous: T) => T)) => {
          const value =
            typeof next === "function"
              ? (next as (previous: T) => T)(hooks.slots[index] as T)
              : next;
          if (!Object.is(value, hooks.slots[index])) {
            hooks.slots[index] = value;
            hooks.dirty = true;
          }
        },
      ];
    },
    useRef: <T,>(initial: T) => {
      const index = hooks.cursor++;
      if (!(index in hooks.slots)) hooks.slots[index] = { current: initial };
      return hooks.slots[index];
    },
    useEffect: (
      callback: () => void | (() => void),
      deps?: readonly unknown[]
    ) => {
      const index = hooks.cursor++;
      const previous = hooks.slots[index] as EffectSlot | undefined;
      if (
        !previous ||
        !deps ||
        !previous.deps ||
        deps.some(
          (value, position) => !Object.is(value, previous.deps?.[position])
        )
      )
        hooks.effects.push({ index, callback, deps });
    },
  };
});

const api = vi.hoisted(() => ({
  history: {
    data: undefined as StockTransferHistory | undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn(async () => ({})),
  },
  query: vi.fn(),
  preview:
    vi.fn<(input: StockTransferInput) => Promise<StockTransferPreview>>(),
  create:
    vi.fn<
      (
        input: StockTransferInput & { previewToken: string; requestId: string }
      ) => Promise<unknown>
    >(),
  previewPending: false,
  createPending: false,
  mutationHooks: vi.fn(),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    ledger: {
      getStockParticipationTransfers: {
        useQuery: (
          input: { ledgerId: 37; categoryId: number; lotId: number },
          options: { enabled: boolean }
        ) => {
          api.query(input, options);
          return api.history;
        },
      },
      previewStockParticipationTransfer: {
        useMutation: () => {
          api.mutationHooks();
          return { mutateAsync: api.preview, isPending: api.previewPending };
        },
      },
      createStockParticipationTransfer: {
        useMutation: () => {
          api.mutationHooks();
          return { mutateAsync: api.create, isPending: api.createPending };
        },
      },
    },
  },
}));

import StockParticipationTransfer, {
  type StockParticipationTransferProps,
} from "./StockParticipationTransfer";
type Element = ReactElement<Record<string, unknown>>;
let props: StockParticipationTransferProps;
let tree: Element | null;
let scope: string | null;
let uuid: ReturnType<typeof vi.fn>;

function unmount() {
  for (const slot of hooks.slots)
    if (
      slot &&
      typeof slot === "object" &&
      "cleanup" in slot &&
      typeof slot.cleanup === "function"
    )
      slot.cleanup();
  hooks.slots = [];
  hooks.effects = [];
  hooks.cursor = 0;
  hooks.dirty = false;
  scope = null;
}
function render(override: Partial<StockParticipationTransferProps> = {}) {
  props = { ...props, ...override };
  const wrapper = StockParticipationTransfer(props);
  if (!wrapper) {
    unmount();
    tree = null;
    return;
  }
  if (scope !== wrapper.key) {
    unmount();
    scope = wrapper.key;
  }
  let passes = 0;
  do {
    hooks.cursor = 0;
    hooks.dirty = false;
    tree = (
      wrapper.type as (input: StockParticipationTransferProps) => Element
    )(props);
    for (const effect of hooks.effects.splice(0)) {
      (hooks.slots[effect.index] as EffectSlot | undefined)?.cleanup?.();
      const cleanup = effect.callback();
      hooks.slots[effect.index] = {
        deps: effect.deps,
        cleanup: typeof cleanup === "function" ? cleanup : undefined,
      } satisfies EffectSlot;
    }
    if (++passes > 20) throw new Error("hook render did not stabilize");
  } while (hooks.dirty);
}
function elements(node: unknown = tree): Element[] {
  if (Array.isArray(node))
    return node.flatMap(child => elements(child ?? null));
  if (
    !node ||
    typeof node !== "object" ||
    !("props" in node) ||
    !("type" in node)
  )
    return [];
  const element = node as Element;
  return [element, ...elements(element.props.children ?? null)];
}
function text(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  if (node && typeof node === "object" && "props" in node)
    return text((node as Element).props.children);
  return "";
}
function html() {
  return tree ? renderToStaticMarkup(tree) : "";
}
function button(name: string) {
  const match = elements().find(
    element =>
      element.type === "button" && text(element.props.children).trim() === name
  );
  if (!match) throw new Error(`button not found: ${name}`);
  return match;
}
async function click(name: string) {
  const element = button(name);
  expect(element.props.disabled).not.toBe(true);
  await (element.props.onClick as () => void | Promise<void>)();
  for (let index = 0; index < 15; index += 1) await Promise.resolve();
  render();
}
function change(
  field: "recipient" | "quantity" | "price" | "note",
  value: string
) {
  const element = elements().find(
    item => item.props.id === `offline-stock-transfer-${field}`
  );
  if (!element) throw new Error(`field not found: ${field}`);
  (element.props.onChange as (event: { target: { value: string } }) => void)({
    target: { value },
  });
  render();
}
function value(field: string) {
  return elements().find(
    element => element.props.id === `offline-stock-transfer-${field}`
  )?.props.value;
}
async function submit() {
  const form = elements().find(element => element.type === "form");
  if (!form) throw new Error("form not found");
  await (
    form.props.onSubmit as (event: FormEvent<HTMLFormElement>) => Promise<void>
  )({ preventDefault: vi.fn() } as unknown as FormEvent<HTMLFormElement>);
  render();
}
async function open() {
  await click("转让");
}
async function fill(amount = "2") {
  await open();
  change("recipient", "202");
  change("quantity", amount);
}
function preview(
  input: StockTransferInput,
  patch: Partial<StockTransferPreview> = {}
): StockTransferPreview {
  return {
    previewToken: "real-server-preview-token",
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    fromUserId: input.fromUserId,
    toUserId: input.toUserId,
    fromName: "来源甲",
    toName: "接收乙",
    symbol: props.symbol,
    stockName: props.stockName,
    currency: props.currency,
    quantity: input.quantity,
    transferPrice: input.transferPrice,
    effectiveAt: new Date(Date.now()).toISOString(),
    settlementDate: "2026-11-29",
    fromRemainingBefore: props.availableQuantity,
    fromRemainingAfter: props.availableQuantity - input.quantity,
    toRemainingBefore: 3,
    toRemainingAfter: 3 + input.quantity,
    rawRealizedPnl: 20,
    countedRealizedPnl: 15,
    realizedPnlCny: 100,
    fxRate: 7,
    fxAsOf: new Date(Date.now()).toISOString(),
    warnings: ["商业强平规则秘密，不应展示"],
    ...patch,
  };
}
function record(patch: Partial<StockTransferRecord> = {}): StockTransferRecord {
  return {
    id: 1,
    requestId: "history-request",
    ledgerId: 37,
    categoryId: 91,
    lotId: 401,
    fromUserId: 101,
    toUserId: 202,
    fromName: "记录来源甲",
    toName: "记录接收乙",
    symbol: "HOOD",
    stockName: "真实记录证券",
    currency: "USD",
    quantity: 1.5,
    transferPrice: 12.34,
    effectiveAt: "2026-11-29T02:00:00Z",
    settlementDate: "2026-11-29",
    rawRealizedPnl: 1,
    countedRealizedPnl: 1,
    rawRealizedPnlCny: 7,
    countedRealizedPnlCny: 7,
    fxRate: 7,
    fxAsOf: "2026-11-29T02:00:00Z",
    note: "",
    createdBy: 9,
    ...patch,
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  unmount();
  tree = null;
  props = {
    ledgerId: 37,
    categoryId: 91,
    lotId: 401,
    fromUserId: 101,
    fromName: "来源甲",
    symbol: "HOOD",
    stockName: "证券名称",
    currency: "USD",
    availableQuantity: 5.12345678,
    marketPrice: 12.34,
    quoteAsOf: "2026-11-29T02:00:00Z",
    members: [
      { userId: 101, name: "来源甲" },
      { userId: 202, name: "接收乙" },
      { userId: 303, name: "接收丙" },
    ],
    canManage: true,
    onTransferred: vi.fn(async () => {}),
  };
  api.history = {
    data: { schemaReady: true, canManage: true, records: [] },
    isLoading: false,
    isError: false,
    refetch: vi.fn(async () => ({})),
  };
  api.query.mockClear();
  api.mutationHooks.mockClear();
  api.preview.mockReset().mockImplementation(async input => preview(input));
  api.create.mockReset().mockResolvedValue({ success: true });
  api.previewPending = false;
  api.createPending = false;
  uuid = vi.fn(() => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  vi.stubGlobal("crypto", { randomUUID: uuid });
  render();
});
afterEach(() => {
  unmount();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("紧凑操作条布局契约", () => {
  it.each([false, true])(
    "compact=%s 两个按钮同排，历史默认不占空白",
    compact => {
      render({ compact });
      const actions = elements().find(
        element => "data-stock-transfer-actions" in element.props
      )!;
      expect(actions.type).toBe("div");
      expect(actions.props.className).toContain("flex");
      expect(actions.props.className).toContain("justify-end");
      expect(
        elements(actions).filter(element => element.type === "button")
      ).toHaveLength(2);
      for (const name of ["转让", "转让记录"]) {
        expect(button(name).props.className).toContain("h-7");
        expect(button(name).props.className).toContain("text-[10px]");
        expect(button(name).props["aria-expanded"]).toBe(false);
        expect(button(name).props["aria-controls"]).toBeTruthy();
      }
      expect(html()).not.toMatch(/[▴▾]/);
      expect(
        elements().some(
          element =>
            element.type === "details" ||
            element.type === "table" ||
            element.type === "form"
        )
      ).toBe(false);
      expect(html()).not.toContain("暂无该成员");
      expect(
        String(tree?.props.className).split(" ").includes("contents")
      ).toBe(compact);
      if (compact) expect(actions.props.className).toContain("col-start-2");
    }
  );
  it("compact 展开的表单、历史、校验错误、成功提示是根的跨列子项", async () => {
    render({ compact: true });
    await fill("6");
    await submit();
    await click("转让记录");
    const directChildren = (tree!.props.children as unknown[])
      .flat()
      .filter(Boolean) as Element[];
    for (const id of [
      "offline-stock-transfer-panel",
      "offline-stock-transfer-history",
    ]) {
      const section = directChildren.find(element => element.props.id === id)!;
      expect(section).toBeDefined();
      expect(section.props.className).toContain("col-span-full");
    }
    expect(
      directChildren.find(element => element.props.role === "alert")?.props
        .className
    ).toContain("col-span-full");
    change("quantity", "2");
    await submit();
    await click("确认转让");
    const status = elements().find(
      element =>
        element.props.role === "status" && text(element).includes("转让成功")
    )!;
    expect(status.props.className).toContain("col-span-full");
  });
  it("compact 加载、权限失败重试、未启用和拒绝管理状态均跨列", () => {
    render({ compact: true });
    api.history.isLoading = true;
    render();
    expect(
      elements().find(element => element.props.role === "status")?.props
        .className
    ).toContain("col-span-full");
    api.history.isLoading = false;
    api.history.isError = true;
    render();
    expect(
      elements().find(element => element.props.role === "alert")?.props
        .className
    ).toContain("col-span-full");
    expect(button("重试")).toBeDefined();
    api.history.isError = false;
    api.history.data!.schemaReady = false;
    render();
    expect(
      elements().find(element => element.props.role === "status")?.props
        .className
    ).toContain("col-span-full");
    api.history.data!.canManage = false;
    render();
    expect(tree?.props.className).toContain("col-span-full");
    expect(html()).toContain("当前无份额转让管理权限");
  });
});

describe("权限、独立scope与真实历史", () => {
  it("canManage=false 不render且不调用任何API hooks", () => {
    api.query.mockClear();
    api.mutationHooks.mockClear();
    render({ canManage: false });
    expect(tree).toBeNull();
    expect(api.query).not.toHaveBeenCalled();
    expect(api.mutationHooks).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });
  it("历史query固定携带当前账本/category/lot，接收人排除本人", async () => {
    expect(api.query).toHaveBeenCalledWith(
      { ledgerId: 37, categoryId: 91, lotId: 401 },
      { enabled: true, retry: false }
    );
    await open();
    const options = elements().filter(element => element.type === "option");
    expect(options.map(element => String(element.props.value))).toEqual([
      "",
      "202",
      "303",
    ]);
    change("recipient", "101");
    change("quantity", "2");
    await submit();
    expect(api.preview).not.toHaveBeenCalled();
    expect(html()).toContain("请选择其他账本成员");
  });
  it("schemaReady=false 明确未启用并且不render接口夹带的测试记录", async () => {
    api.history.data = {
      schemaReady: false,
      canManage: true,
      records: [record({ fromName: "测试假记录不可出现" })],
    };
    render();
    await open();
    expect(html()).toContain("功能尚未启用");
    expect(html()).not.toContain("测试假记录");
    expect(elements().some(element => element.type === "form")).toBe(false);
  });
  it("服务端canManage=false、权限查询失败均不暴露旧历史或表单", async () => {
    api.history.data = {
      schemaReady: true,
      canManage: false,
      records: [record()],
    };
    render();
    expect(html()).not.toContain("记录来源甲");
    expect(elements().some(element => element.type === "form")).toBe(false);
    api.history.data.canManage = true;
    api.history.isError = true;
    render();
    await open();
    expect(html()).toContain("无法核验");
    expect(html()).not.toContain("记录来源甲");
  });
  it("历史仅展示同scope本人相关真实记录，关闭表单也保留只读历史", async () => {
    api.history.data = {
      schemaReady: true,
      canManage: true,
      records: [
        record(),
        record({ id: 2, categoryId: 92, fromName: "其他分类隐私" }),
        record({ id: 3, lotId: 999, fromName: "其他批次隐私" }),
        record({
          id: 4,
          fromUserId: 303,
          toUserId: 404,
          fromName: "其他成员隐私",
        }),
      ],
    };
    render();
    expect(html()).not.toContain("记录来源甲");
    expect(button("转让记录").props["aria-expanded"]).toBe(false);
    await click("转让记录");
    expect(html()).toContain("记录来源甲");
    expect(html()).toContain("1.5 股");
    expect(html()).toContain("12.34 USD");
    expect(html()).toContain("2026/11/29");
    expect(html()).not.toContain("其他分类隐私");
    expect(html()).not.toContain("其他批次隐私");
    expect(html()).not.toContain("其他成员隐私");
    expect(html()).toContain("table-fixed");
    expect(html()).not.toContain("overflow-x-auto");
    await open();
    await click("转让");
    expect(elements().some(element => element.type === "form")).toBe(false);
    expect(html()).toContain("记录来源甲");
  });
  it("只读允许查看记录但禁止预览和提交；无可转份额也禁止", async () => {
    render({ disabled: true });
    await open();
    expect(html()).toContain("当前只读");
    expect(
      elements().find(element => element.type === "fieldset")?.props.disabled
    ).toBe(true);
    await submit();
    expect(api.preview).not.toHaveBeenCalled();
    render({ disabled: false, availableQuantity: 0 });
    await submit();
    expect(html()).toContain("未分配份额不可转让");
    expect(api.preview).not.toHaveBeenCalled();
  });
  it("空历史默认不铺空白，仍可展开查看；最近记录仅展示10条", async () => {
    expect(button("转让记录").props["aria-expanded"]).toBe(false);
    expect(html()).not.toContain("暂无该成员的转让记录");
    await click("转让记录");
    expect(html()).toContain("暂无该成员的转让记录");
    expect(elements().filter(element => element.type === "tbody")).toHaveLength(
      0
    );
    api.history.data = {
      schemaReady: true,
      canManage: true,
      records: Array.from({ length: 12 }, (_, index) =>
        record({
          id: index + 1,
          effectiveAt: new Date(1_795_910_400_000 + index * 1000).toISOString(),
        })
      ),
    };
    render();
    expect(
      elements().filter(element => element.type === "tbody")[0].props.children
    ).toHaveLength(10);
  });
});

describe("数量、原币与输入失效", () => {
  it.each(["", "0", "-1", "NaN", "Infinity", "6", "0.000000001"])(
    "股票拒绝无效或超来源份额数量 %s",
    async amount => {
      await fill(amount);
      await submit();
      expect(api.preview).not.toHaveBeenCalled();
      expect(html()).toContain('role="alert"');
    }
  );
  it("股票沿用小数规则，部分及全部均提交真实来源可转量", async () => {
    await fill("1.12345678");
    await submit();
    expect(api.preview.mock.calls[0][0].quantity).toBe(1.12345678);
    await click("全部");
    await submit();
    expect(api.preview.mock.calls[1][0].quantity).toBe(props.availableQuantity);
  });
  it("股票超过数据库8位精度时明确提醒，不静默截取或发送", async () => {
    await fill("1.123456789");
    await submit();
    expect(api.preview).not.toHaveBeenCalled();
    expect(html()).toContain("转让数量最多支持 8 位小数");
    expect(value("quantity")).toBe("1.123456789");
  });
  it("转让价超过8位精度时明确提醒，并保留管理员填写值", async () => {
    await fill();
    change("price", "12.123456789");
    await submit();
    expect(api.preview).not.toHaveBeenCalled();
    expect(html()).toContain("转让价最多支持 8 位小数");
    expect(value("price")).toBe("12.123456789");
  });
  it.each(["0.000000001", "1.123456789"])(
    "数字币拒绝低于最小量或超过8位 %s",
    async amount => {
      render({ symbol: "CRYPTO:BTC-USDT", currency: "USDT" });
      await fill(amount);
      await submit();
      expect(api.preview).not.toHaveBeenCalled();
      expect(html()).toContain("最多 8 位");
    }
  );
  it("最小1e-8币有效，USDT不当作USD或CNY且默认行情允许覆盖", async () => {
    render({
      symbol: "CRYPTO:BTC-USDT",
      currency: "USDT",
      availableQuantity: 1e-8,
      marketPrice: 91234.56,
    });
    await fill("0.00000001");
    expect(value("price")).toBe("91234.56");
    change("price", "90000.12");
    await submit();
    expect(api.preview.mock.calls[0][0]).toMatchObject({
      quantity: 1e-8,
      transferPrice: 90000.12,
    });
    expect(html()).toContain("90000.12 USDT");
    expect(html()).not.toContain("90000.12 USD ");
    expect(html()).toContain("报价时间");
    expect(html()).toContain("北京时间");
  });
  it("CNY原币价不套USD，没有行情不伪造价格", async () => {
    render({
      symbol: "600519.SH",
      currency: "CNY",
      marketPrice: null,
      quoteAsOf: null,
    });
    await fill();
    expect(value("price")).toBe("");
    expect(html()).toContain("暂无行情价");
    expect(html()).toContain("报价时间：暂未提供");
    await submit();
    expect(api.preview).not.toHaveBeenCalled();
    change("price", "1500");
    await submit();
    expect(html()).toContain("1500 CNY");
  });
  it.each(["recipient", "quantity", "price", "note"] as const)(
    "修改 %s 清除旧preview及旧确认",
    async field => {
      await fill();
      await submit();
      expect(button("确认转让")).toBeDefined();
      change(
        field,
        field === "recipient"
          ? "303"
          : field === "quantity"
            ? "1"
            : field === "price"
              ? "13"
              : "更新备注"
      );
      expect(
        elements().some(
          element => element.props["aria-label"] === "转让确认摘要"
        )
      ).toBe(false);
      expect(api.create).not.toHaveBeenCalled();
    }
  );
  it("切换来源/分类/批次不复用输入，移除接收人或外部份额改变不复用预览", async () => {
    await fill();
    await submit();
    render({ availableQuantity: 4 });
    expect(html()).not.toContain("请再次核对并确认");
    await submit();
    render({ members: props.members.filter(member => member.userId !== 202) });
    expect(html()).not.toContain("请再次核对并确认");
    await submit();
    expect(api.preview).toHaveBeenCalledTimes(2);
    render({ categoryId: 92, lotId: 402, fromUserId: 303 });
    await open();
    expect(value("quantity")).toBe("");
    expect(value("recipient")).toBe("");
    expect(api.query).toHaveBeenLastCalledWith(
      { ledgerId: 37, categoryId: 92, lotId: 402 },
      { enabled: true, retry: false }
    );
  });
});

describe("服务器预检 -> inline二次确认、幂等与失效", () => {
  it("预览只读不create；确认摘要聚焦名字数量价格时间，不展示商业规则；成功刷新并清表单", async () => {
    await fill();
    change("note", "管理员备注");
    await submit();
    expect(api.create).not.toHaveBeenCalled();
    expect(uuid).not.toHaveBeenCalled();
    expect(html()).toContain("来源甲 → 接收乙");
    expect(html()).toContain("原币价格");
    expect(html()).toContain("确认时生效，不回填历史");
    expect(html()).toContain("20 USD；计入 15 USD；折合 100 CNY");
    expect(html()).not.toContain("商业强平规则秘密");
    expect(html()).not.toContain("window.confirm");
    await click("确认转让");
    expect(api.create).toHaveBeenCalledOnce();
    expect(api.create.mock.calls[0][0]).toEqual({
      ledgerId: 37,
      categoryId: 91,
      lotId: 401,
      fromUserId: 101,
      toUserId: 202,
      quantity: 2,
      transferPrice: 12.34,
      note: "管理员备注",
      previewToken: "real-server-preview-token",
      requestId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    });
    expect(api.history.refetch).toHaveBeenCalledOnce();
    expect(props.onTransferred).toHaveBeenCalledOnce();
    expect(value("quantity")).toBe("");
    expect(value("recipient")).toBe("");
    expect(value("note")).toBe("");
    expect(html()).toContain("不自动操作钱包或卖出");
  });
  it("create失败保留输入和preview，同一请求重试复用一次生成的requestId", async () => {
    api.create.mockRejectedValueOnce(new Error("network timeout"));
    await fill();
    await submit();
    await click("确认转让");
    expect(value("quantity")).toBe("2");
    expect(html()).toContain("输入已保留");
    expect(props.onTransferred).not.toHaveBeenCalled();
    await click("确认转让");
    expect(uuid).toHaveBeenCalledOnce();
    expect(api.create.mock.calls[1][0].requestId).toBe(
      api.create.mock.calls[0][0].requestId
    );
    expect(props.onTransferred).toHaveBeenCalledOnce();
  });
  it("失败后修改输入并重新预览必须生成新requestID，旧请求不能复用", async () => {
    api.create.mockRejectedValueOnce(new Error("timeout"));
    await fill();
    await submit();
    await click("确认转让");
    change("quantity", "1");
    await submit();
    uuid.mockReturnValueOnce("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    await click("确认转让");
    expect(uuid).toHaveBeenCalledTimes(2);
    expect(api.create.mock.calls[1][0]).toMatchObject({
      quantity: 1,
      requestId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    });
  });
  it("过期预览明确提示重新预览，确认按钮禁止且事件守卫不create", async () => {
    api.preview.mockImplementation(async input =>
      preview(input, { expiresAt: new Date(Date.now() - 1).toISOString() })
    );
    await fill();
    await submit();
    expect(html()).toContain("预览已过期");
    expect(button("确认转让").props.disabled).toBe(true);
    await (button("确认转让").props.onClick as () => void)();
    expect(api.create).not.toHaveBeenCalled();
  });
  it("服务器expiresAt定时过期也禁止create", async () => {
    vi.useFakeTimers();
    await fill();
    await submit();
    vi.advanceTimersByTime(60_001);
    render();
    expect(html()).toContain("预览已过期");
    expect(api.create).not.toHaveBeenCalled();
  });
  it("pending refs阻止同一tick重复预览、确认和收起；仅一条create", async () => {
    const pre = deferred<StockTransferPreview>();
    api.preview.mockReturnValueOnce(pre.promise);
    await fill();
    const form = elements().find(element => element.type === "form")!;
    const handler = form.props.onSubmit as (
      event: FormEvent<HTMLFormElement>
    ) => Promise<void>;
    const event = {
      preventDefault: vi.fn(),
    } as unknown as FormEvent<HTMLFormElement>;
    const first = handler(event),
      second = handler(event);
    render();
    expect(api.preview).toHaveBeenCalledOnce();
    expect(
      elements().find(element => element.type === "fieldset")?.props.disabled
    ).toBe(true);
    pre.resolve(preview(api.preview.mock.calls[0][0]));
    await Promise.all([first, second]);
    render();
    const post = deferred<unknown>();
    api.create.mockReturnValueOnce(post.promise);
    const confirm = button("确认转让").props.onClick as () => void;
    confirm();
    confirm();
    render();
    expect(api.create).toHaveBeenCalledOnce();
    expect(button("转让").props.disabled).toBe(true);
    post.resolve({ success: true });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    render();
  });
  it("错误来源/目标的预览、已卸载scope迟到回执不能进入确认", async () => {
    api.preview.mockImplementationOnce(async input =>
      preview(input, { fromUserId: 303 })
    );
    await fill();
    await submit();
    expect(html()).not.toContain("请再次核对并确认");
    expect(api.create).not.toHaveBeenCalled();
    api.preview.mockImplementationOnce(async input =>
      preview(input, { toUserId: 303 })
    );
    await submit();
    expect(html()).not.toContain("请再次核对并确认");
    const late = deferred<StockTransferPreview>();
    api.preview.mockReturnValueOnce(late.promise);
    const form = elements().find(element => element.type === "form")!;
    const pending = (
      form.props.onSubmit as (
        event: FormEvent<HTMLFormElement>
      ) => Promise<void>
    )({ preventDefault: vi.fn() } as unknown as FormEvent<HTMLFormElement>);
    render({ fromUserId: 303 });
    late.resolve(
      preview({ ...api.preview.mock.calls.at(-1)![0], fromUserId: 101 })
    );
    await pending;
    render();
    expect(html()).not.toContain("请再次核对并确认");
    expect(api.create).not.toHaveBeenCalled();
  });
  it("预检失败保留输入且不原样泄露服务端商业规则错误；取消确认不create", async () => {
    api.preview.mockRejectedValueOnce(new Error("商业强平规则秘密"));
    await fill();
    await submit();
    expect(value("quantity")).toBe("2");
    expect(html()).toContain("预览失败");
    expect(html()).not.toContain("商业强平规则秘密");
    await submit();
    await click("取消确认");
    expect(html()).not.toContain("请再次核对并确认");
    expect(api.create).not.toHaveBeenCalled();
  });
  it("提交期间外部余量刷新不丢弃成功回执，仍清输入和刷新父层", async () => {
    const post = deferred<unknown>();
    api.create.mockReturnValueOnce(post.promise);
    await fill();
    await submit();
    (button("确认转让").props.onClick as () => void)();
    render({ availableQuantity: 3.123456789 });
    post.resolve({ success: true });
    for (let index = 0; index < 15; index += 1) await Promise.resolve();
    render();
    expect(api.history.refetch).toHaveBeenCalledOnce();
    expect(props.onTransferred).toHaveBeenCalledOnce();
    expect(value("quantity")).toBe("");
    expect(html()).toContain("转让成功");
    expect(html()).not.toContain("请再次核对并确认");
  });
  it("成功后父层刷新失败只提示刷新问题，不保留可重复确认请求", async () => {
    props.onTransferred = vi.fn(async () => {
      throw new Error("refresh failed");
    });
    render();
    await fill();
    await submit();
    await click("确认转让");
    expect(html()).toContain("转让已成功");
    expect(html()).toContain("请勿重复提交");
    expect(value("quantity")).toBe("");
    expect(html()).not.toContain("请再次核对并确认");
  });
});

// 与 hook slot 回归并存：真实 React hooks + ReactDOM 事件，仅 tRPC 为离线 fixture。
// jsdom 由环境变量指定项目外安装路径，不修改依赖/lockfile，不启动服务或 DB。
describe("真实 React DOM 离线回归", () => {
  let dom: any;
  let React: typeof import("react");
  let createRoot: typeof import("react-dom/client").createRoot;
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;
  let Component: typeof StockParticipationTransfer;
  const globalDescriptors = new Map<string, PropertyDescriptor | undefined>();

  beforeAll(async () => {
    const require = createRequire(import.meta.url);
    const { JSDOM } = require(
      process.env.STOCK_TRANSFER_JSDOM_MODULE ||
        process.env.STOCK_BUY_EDIT_JSDOM_MODULE ||
        "jsdom"
    );
    dom = new JSDOM("<!doctype html><html><body></body></html>", {
      url: "http://localhost",
    });
    const globals: Record<string, unknown> = { IS_REACT_ACT_ENVIRONMENT: true };
    for (const key of [
      "window",
      "document",
      "navigator",
      "HTMLElement",
      "HTMLInputElement",
      "HTMLTextAreaElement",
      "HTMLSelectElement",
      "Node",
      "Event",
      "MouseEvent",
      "Element",
    ])
      globals[key] = dom.window[key];
    for (const [key, value] of Object.entries(globals)) {
      globalDescriptors.set(
        key,
        Object.getOwnPropertyDescriptor(globalThis, key)
      );
      Object.defineProperty(globalThis, key, {
        configurable: true,
        writable: true,
        value,
      });
    }
    React = await vi.importActual<typeof import("react")>("react");
    ({ createRoot } = await import("react-dom/client"));
    const { ChevronDown, Minus, Plus } = await import("lucide-react");
    const source = readFileSync(
      new URL("./StockParticipationTransfer.tsx", import.meta.url),
      "utf8"
    );
    const ast = ts.createSourceFile(
      "StockParticipationTransfer.tsx",
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
    const moduleSource = ast.statements
      .filter(node => !ts.isImportDeclaration(node))
      .map(node => node.getText(ast))
      .join("\n");
    const scope = {
      ...instruments,
      ...percentageHelpers,
      ...recipientSummaryHelpers,
      useState: React.useState,
      useEffect: React.useEffect,
      useId: React.useId,
      useRef: React.useRef,
      ChevronDown,
      Minus,
      Plus,
      trpc: {
        ledger: {
          getStockParticipationTransfers: {
            useQuery: (input: unknown, options: unknown) => {
              api.query(input, options);
              return api.history;
            },
          },
          previewStockParticipationTransfer: {
            useMutation: () => {
              api.mutationHooks();
              return {
                mutateAsync: api.preview,
                isPending: api.previewPending,
              };
            },
          },
          createStockParticipationTransfer: {
            useMutation: () => {
              api.mutationHooks();
              return { mutateAsync: api.create, isPending: api.createPending };
            },
          },
        },
      },
    };
    const exports: { default?: typeof Component } = {};
    new Function(
      "exports",
      "React",
      ...Object.keys(scope),
      ts.transpileModule(moduleSource, {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.React,
        },
      }).outputText
    )(exports, React, ...Object.values(scope));
    Component = exports.default!;
  });
  beforeEach(async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    api.query.mockClear();
    api.mutationHooks.mockClear();
    await domRender();
  });
  afterEach(async () => {
    await React.act(async () => root.unmount());
    container.remove();
  });
  afterAll(() => {
    dom.window.close();
    globalDescriptors.forEach((descriptor, key) => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    });
  });
  async function domRender(
    patch: Partial<StockParticipationTransferProps> = {}
  ) {
    props = { ...props, ...patch };
    await React.act(async () =>
      root.render(
        React.createElement(
          "div",
          {
            className: "grid grid-cols-[auto_minmax(0,1fr)]",
            "data-member-footer": true,
          },
          React.createElement("span", null, "剩余50%"),
          React.createElement(Component, props)
        )
      )
    );
  }
  function domButton(label: string): HTMLButtonElement {
    const node = Array.from(container.querySelectorAll("button")).find(
      element => element.textContent?.trim() === label
    );
    if (!node) throw new Error(`Missing DOM button: ${label}`);
    return node;
  }
  async function domClick(label: string) {
    await React.act(async () => domButton(label).click());
  }
  function domField(
    field: string
  ): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
    const node = container.querySelector<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >(`[id$="-${field}"]`);
    if (!node) throw new Error(`Missing DOM field: ${field}`);
    return node;
  }
  async function domChange(field: string, value: string) {
    const node = domField(field);
    const prototype =
      field === "recipient"
        ? dom.window.HTMLSelectElement.prototype
        : field === "note"
          ? dom.window.HTMLTextAreaElement.prototype
          : dom.window.HTMLInputElement.prototype;
    await React.act(async () => {
      Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(
        node,
        value
      );
      node.dispatchEvent(
        new dom.window.Event(field === "recipient" ? "change" : "input", {
          bubbles: true,
        })
      );
    });
  }
  async function domSubmit() {
    await React.act(async () =>
      container
        .querySelector("form")!
        .dispatchEvent(
          new dom.window.Event("submit", { bubbles: true, cancelable: true })
        )
    );
  }
  async function domFill(quantity = "2") {
    await domClick("转让");
    await domChange("recipient", "202");
    await domChange("quantity", quantity);
  }
  function controlledBy(label: string) {
    return document.getElementById(
      domButton(label).getAttribute("aria-controls")!
    );
  }
  const summary = () => container.querySelector('[aria-label="转让确认摘要"]');

  it.each([false, true])(
    "compact=%s 真实DOM按钮同排、默认折叠、可独立展开空记录",
    async compact => {
      await domRender({ compact });
      const scopeNode = container.querySelector("[data-stock-transfer-scope]")!;
      const actions = container.querySelector("[data-stock-transfer-actions]")!;
      expect(scopeNode.classList.contains("contents")).toBe(compact);
      expect(actions.classList.contains("justify-end")).toBe(true);
      expect(actions.classList.contains("col-start-2")).toBe(compact);
      expect(domButton("转让").parentElement).toBe(actions);
      expect(domButton("转让记录").parentElement).toBe(actions);
      for (const label of ["转让", "转让记录"]) {
        expect(domButton(label).classList.contains("h-7")).toBe(true);
        expect(domButton(label).classList.contains("text-[10px]")).toBe(true);
        expect(domButton(label).getAttribute("aria-expanded")).toBe("false");
        expect(domButton(label).querySelector("svg")).not.toBeNull();
        expect(controlledBy(label)).toBeNull();
      }
      expect(container.querySelector("details,table,form")).toBeNull();
      expect(container.textContent).not.toContain("暂无该成员");
      await domClick("转让记录");
      expect(domButton("转让记录").getAttribute("aria-expanded")).toBe("true");
      expect(controlledBy("转让记录")?.tagName).toBe("SECTION");
      expect(controlledBy("转让记录")?.parentElement).toBe(scopeNode);
      expect(
        controlledBy("转让记录")?.classList.contains("col-span-full")
      ).toBe(compact);
      expect(container.textContent).toContain("暂无该成员的转让记录");
      expect(container.querySelector("form")).toBeNull();
      await domClick("转让记录");
      expect(controlledBy("转让记录")).toBeNull();
      expect(container.textContent).not.toContain("暂无该成员");
      expect(api.preview).not.toHaveBeenCalled();
      expect(api.create).not.toHaveBeenCalled();
    }
  );
  it("compact 表单和真实记录跨父完整两列，两个展开互不占用按钮窄列", async () => {
    api.history.data!.records = [
      record(),
      // Deliberately inject a wrong runtime ledger to verify it is never displayed.
      record({ id: 2, ledgerId: 52 as unknown as 37, fromName: "其他账本隐私" }),
      record({ id: 3, lotId: 999, fromName: "其他批次隐私" }),
      record({ id: 4, categoryId: 92, fromName: "其他分类隐私" }),
      record({
        id: 5,
        fromUserId: 303,
        toUserId: 404,
        fromName: "其他成员隐私",
      }),
    ];
    await domRender({ compact: true });
    expect(api.query).toHaveBeenLastCalledWith(
      { ledgerId: 37, categoryId: 91, lotId: 401 },
      { enabled: true, retry: false }
    );
    await domClick("转让记录");
    await domClick("转让");
    const scopeNode = container.querySelector("[data-stock-transfer-scope]")!;
    for (const label of ["转让", "转让记录"]) {
      const panel = controlledBy(label)!;
      expect(panel.parentElement).toBe(scopeNode);
      expect(panel.classList.contains("col-span-full")).toBe(true);
      expect(panel.closest("[data-stock-transfer-actions]")).toBeNull();
    }
    expect(
      container.querySelector("table")?.classList.contains("table-fixed")
    ).toBe(true);
    expect(container.textContent).toContain("记录来源甲");
    expect(container.textContent).toContain("1.5 股");
    expect(container.textContent).toContain("12.34 USD");
    expect(container.textContent).not.toMatch(/其他(账本|批次|分类|成员)隐私/);
    await domClick("转让");
    expect(container.querySelector("form")).toBeNull();
    expect(container.querySelector("table")).not.toBeNull();
  });
  it("compact 数量与价格八位验证保留输入，错误跨列且不发预览请求", async () => {
    await domRender({ compact: true });
    await domFill("1.123456789");
    await domSubmit();
    expect(container.textContent).toContain("转让数量最多支持 8 位小数");
    expect(domField("quantity").value).toBe("1.123456789");
    expect(
      container
        .querySelector('[role="alert"]')
        ?.classList.contains("col-span-full")
    ).toBe(true);
    await domChange("quantity", "1.12345678");
    await domChange("price", "12.123456789");
    await domSubmit();
    expect(container.textContent).toContain("转让价最多支持 8 位小数");
    expect(domField("price").value).toBe("12.123456789");
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });
  it("compact 最小数字币数量可预览，预览不写，失败重试幂等且成功提示跨列", async () => {
    await domRender({
      compact: true,
      symbol: "CRYPTO:BTC-USDT",
      currency: "USDT",
      availableQuantity: 1e-8,
    });
    await domFill("0.00000001");
    await domSubmit();
    expect(api.preview).toHaveBeenCalledOnce();
    expect(api.preview.mock.calls[0][0].quantity).toBe(1e-8);
    expect(summary()?.textContent).toContain("12.34 USDT");
    expect(summary()?.textContent).not.toContain("商业强平规则秘密");
    expect(api.create).not.toHaveBeenCalled();
    api.create.mockRejectedValueOnce(new Error("timeout"));
    await domClick("确认转让");
    expect(domField("quantity").value).toBe("0.00000001");
    expect(summary()).not.toBeNull();
    expect(container.textContent).toContain("输入已保留");
    expect(
      container
        .querySelector('[role="alert"]')
        ?.classList.contains("col-span-full")
    ).toBe(true);
    await domClick("确认转让");
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(api.create.mock.calls[0][0]).toEqual(api.create.mock.calls[1][0]);
    expect(uuid).toHaveBeenCalledOnce();
    expect(api.history.refetch).toHaveBeenCalledOnce();
    expect(props.onTransferred).toHaveBeenCalledOnce();
    expect(summary()).toBeNull();
    expect(domField("quantity").value).toBe("");
    expect(
      container
        .querySelector('[role="status"]')
        ?.classList.contains("col-span-full")
    ).toBe(true);
    expect(container.textContent).toContain("不自动操作钱包或卖出");
  });
  it("只读可看记录但禁止预览，服务端撤权及客户端scope切换均移除历史和确认", async () => {
    api.history.data!.records = [record()];
    await domRender({ compact: true, disabled: true });
    await domClick("转让记录");
    await domClick("转让");
    expect(container.textContent).toContain("记录来源甲");
    expect(container.querySelector("fieldset")!.disabled).toBe(true);
    await domSubmit();
    expect(api.preview).not.toHaveBeenCalled();
    await domRender({ disabled: false });
    await domChange("recipient", "202");
    await domChange("quantity", "2");
    await domSubmit();
    expect(summary()).not.toBeNull();
    api.history.data!.canManage = false;
    await domRender();
    expect(summary()).toBeNull();
    expect(container.querySelector("table,form")).toBeNull();
    expect(container.textContent).not.toContain("记录来源甲");
    expect(container.textContent).toContain("当前无份额转让管理权限");
    expect(
      container
        .querySelector("[data-member-footer] > p")
        ?.classList.contains("col-span-full")
    ).toBe(true);
    api.history.data!.canManage = true;
    await domRender({ lotId: 402, fromUserId: 303 });
    expect(domButton("转让记录").getAttribute("aria-expanded")).toBe("false");
    await domClick("转让");
    expect(domField("quantity").value).toBe("");
    expect(domField("recipient").value).toBe("");
    expect(api.create).not.toHaveBeenCalled();
  });
  it("权限核验失败不泄露旧历史，重试状态跨列且无管理权限不调用API hooks", async () => {
    await domRender({ compact: true });
    api.history.data!.records = [record()];
    await domClick("转让记录");
    api.history.isError = true;
    await domRender();
    expect(container.textContent).not.toContain("记录来源甲");
    expect(container.querySelector("table,form")).toBeNull();
    expect(
      container
        .querySelector('[role="alert"]')
        ?.classList.contains("col-span-full")
    ).toBe(true);
    await domClick("重试");
    expect(api.history.refetch).toHaveBeenCalledOnce();
    api.query.mockClear();
    api.mutationHooks.mockClear();
    await domRender({ canManage: false });
    expect(container.querySelector("[data-stock-transfer-scope]")).toBeNull();
    expect(api.query).not.toHaveBeenCalled();
    expect(api.mutationHooks).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });
  async function domPercent(
    patch: Partial<StockParticipationTransferProps> = {}
  ) {
    await domRender({
      compact: true,
      symbol: "CRYPTO:BTC-USDT",
      currency: "USDT",
      totalQuantity: 655,
      availableQuantity: 163.75,
      cnyRate: 6.654,
      marketPrice: 100,
      ...patch,
    });
    await domClick("转让");
    await domChange("recipient", "202");
  }
  function exact(marker: string) {
    return container
      .querySelector(`[data-stock-transfer-${marker}]`)
      ?.getAttribute("data-value-exact");
  }
  async function domStep(direction: "增加" | "减少") {
    await React.act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          `[aria-label="${direction}转让比例1%"]`
        )!
        .click()
    );
  }

  it("百分比真实DOM：655批次、来源25%，1%=6.55币，5%新价90、市值及FX精确，成功清比例且沿用旧quantity协议", async () => {
    await domPercent();
    expect(controlledBy("转让")?.classList.contains("col-span-full")).toBe(
      true
    );
    expect(container.textContent).toContain("转让比例（整笔持仓）");
    expect(container.textContent).toContain("来源当前持有25%");
    expect(container.textContent).toContain("每1%对应6.55币");
    expect(container.querySelector('[id$="-quantity"]')).toBeNull();
    expect(domField("percentage").getAttribute("max")).toBe("25");
    expect(domField("percentage").getAttribute("step")).toBe("1");
    expect(domField("percentage").classList.contains("text-center")).toBe(true);
    await domStep("增加");
    expect(domField("percentage").value).toBe("1");
    expect(exact("quantity")).toBe("6.55");
    expect(
      container.querySelector<HTMLButtonElement>(
        '[aria-label="减少转让比例1%"]'
      )!.disabled
    ).toBe(true);
    await domStep("增加");
    expect(domField("percentage").value).toBe("2");
    await domStep("减少");
    expect(domField("percentage").value).toBe("1");
    await domChange("percentage", "5");
    await domChange("price", "90");
    expect(exact("percentage")).toBe("5");
    expect(exact("quantity")).toBe("32.75");
    expect(exact("market-value")).toBe("2947.5");
    expect(exact("cny-value")).toBe(String(32.75 * 90 * 6.654));
    expect(
      container
        .querySelector("[data-stock-transfer-cny-value]")
        ?.textContent?.trim()
    ).toBe(
      `${(32.75 * 90 * 6.654).toLocaleString("zh-CN", { useGrouping: false, maximumFractionDigits: 2 })} CNY`
    );
    for (const marker of ["quantity", "market-value", "cny-value"]) {
      const node = container.querySelector(`[data-stock-transfer-${marker}]`)!;
      expect(node.getAttribute("data-readonly")).toBe("true");
      expect(node.getAttribute("aria-readonly")).toBe("true");
    }
    expect(container.textContent).toContain("不是盈亏，不扣钱包");
    await domSubmit();
    expect(api.preview).toHaveBeenCalledOnce();
    expect(api.preview.mock.calls[0][0]).toEqual({
      ledgerId: 37,
      categoryId: 91,
      lotId: 401,
      fromUserId: 101,
      toUserId: 202,
      quantity: 32.75,
      transferPrice: 90,
    });
    expect(api.create).not.toHaveBeenCalled();
    await domClick("确认转让");
    expect(api.create.mock.calls[0][0].quantity).toBe(32.75);
    expect(domField("percentage").value).toBe("");
    expect(summary()).toBeNull();
    expect(exact("quantity")).toBe("");
  });
  it.each(["", "0", "-1", "1.5", "26", "NaN", "1e1"])(
    "百分比真实DOM拒绝坏输入%s，保留原文不钳制、不预览",
    async input => {
      await domPercent();
      await domChange("percentage", input);
      await domSubmit();
      expect(domField("percentage").value).toBe(input);
      expect(exact("quantity")).toBe("");
      expect(exact("market-value")).toBe("");
      expect(
        container.querySelector("[data-stock-transfer-percentage-error]")
          ?.textContent
      ).toBeTruthy();
      expect(container.querySelector('[role="alert"]')).not.toBeNull();
      expect(api.preview).not.toHaveBeenCalled();
      expect(api.create).not.toHaveBeenCalled();
    }
  );
  it("百分比最大向下取整，不称全部；不足1%明确不能按整1%转让", async () => {
    await domPercent({ availableQuantity: 167.025 });
    expect(container.textContent).toContain("来源当前持有25.5%");
    expect(domField("percentage").getAttribute("max")).toBe("25");
    expect(
      Array.from(container.querySelectorAll("button")).some(
        node => node.textContent === "全部"
      )
    ).toBe(false);
    await domClick("最大");
    expect(domField("percentage").value).toBe("25");
    expect(exact("quantity")).toBe("163.75");
    expect(
      container.querySelector<HTMLButtonElement>(
        '[aria-label="增加转让比例1%"]'
      )!.disabled
    ).toBe(true);
    await domRender({ availableQuantity: 3.275 });
    expect(domField("percentage").value).toBe("25");
    expect(domField("percentage").getAttribute("max")).toBe("0");
    expect(container.textContent).toContain("不足1%，不能按整1%转让");
    expect(domButton("最大").disabled).toBe(true);
    await domChange("percentage", "1");
    await domSubmit();
    expect(api.preview).not.toHaveBeenCalled();
    expect(domField("percentage").value).toBe("1");
  });
  it("百分比缺真实FX仅人民币为—；空价/无效价原币与人民币均—且明确提示", async () => {
    await domPercent({ cnyRate: null });
    await domChange("percentage", "5");
    await domChange("price", "90");
    expect(exact("quantity")).toBe("32.75");
    expect(exact("market-value")).toBe("2947.5");
    expect(exact("cny-value")).toBe("");
    expect(
      container.querySelector("[data-stock-transfer-cny-value]")?.textContent
    ).toContain("— CNY");
    expect(
      container.querySelector("[data-stock-transfer-market-value-error]")
        ?.textContent
    ).toBeTruthy();
    for (const price of ["", "0", "NaN", "90.123456789"]) {
      await domChange("price", price);
      expect(exact("quantity")).toBe("32.75");
      expect(exact("market-value")).toBe("");
      expect(exact("cny-value")).toBe("");
      expect(
        container.querySelector("[data-stock-transfer-market-value-error]")
          ?.textContent
      ).toBeTruthy();
      await domSubmit();
      expect(api.preview).not.toHaveBeenCalled();
    }
    await domRender({ currency: "CNY", cnyRate: 1 });
    expect(container.querySelector("form")).toBeNull();
    await domClick("转让");
    await domChange("percentage", "5");
    await domChange("price", "90");
    expect(exact("cny-value")).toBe("2947.5");
  });
  it("父prepare取消不展开、不写；成功可重渲染解除disabled，收起不再调用", async () => {
    const prepare = vi.fn(() => false);
    await domRender({
      compact: true,
      totalQuantity: 655,
      availableQuantity: 163.75,
      disabled: true,
      disabledReason: "来源档案只读原因",
      onBeforeExpand: prepare,
    });
    await domClick("转让");
    expect(prepare).toHaveBeenCalledOnce();
    expect(domButton("转让").getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector("form")).toBeNull();
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
    prepare.mockReturnValue(true);
    await domClick("转让");
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("来源档案只读原因");
    expect(container.querySelector("fieldset")!.disabled).toBe(true);
    await domSubmit();
    expect(api.preview).not.toHaveBeenCalled();
    await domRender({ disabled: false });
    expect(container.querySelector("fieldset")!.disabled).toBe(false);
    expect(container.textContent).not.toContain("来源档案只读原因");
    await domChange("recipient", "202");
    await domChange("percentage", "5");
    await domSubmit();
    expect(summary()).not.toBeNull();
    expect(api.create).not.toHaveBeenCalled();
    await domClick("转让");
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(summary()).toBeNull();
  });
  it("百分比比例/价格/总量/余量/FX变化均使等待中的旧preview revision失效", async () => {
    await domPercent();
    await domChange("percentage", "5");
    for (const change of [
      () => domChange("percentage", "4"),
      () => domChange("price", "90"),
      () => domRender({ totalQuantity: 600 }),
      () => domRender({ availableQuantity: 150 }),
      () => domRender({ cnyRate: 6.7 }),
    ]) {
      const late = deferred<StockTransferPreview>();
      api.preview.mockReturnValueOnce(late.promise);
      await domSubmit();
      const input = api.preview.mock.calls.at(-1)![0];
      expect(domButton("转让").disabled).toBe(true);
      await change();
      await React.act(async () => late.resolve(preview(input)));
      expect(summary()).toBeNull();
      expect(api.create).not.toHaveBeenCalled();
      expect(domButton("转让").disabled).toBe(false);
    }
    await domSubmit();
    expect(summary()).not.toBeNull();
    await domChange("percentage", "3");
    expect(summary()).toBeNull();
    await domSubmit();
    expect(summary()).not.toBeNull();
    await domChange("price", "91");
    expect(summary()).toBeNull();
  });
  it("百分比等待预览时disabled、服务端撤权或scope卸载均拒绝迟到回执", async () => {
    await domPercent();
    await domChange("percentage", "5");
    for (const boundary of ["disabled", "permission", "scope"]) {
      const late = deferred<StockTransferPreview>();
      api.preview.mockReturnValueOnce(late.promise);
      await domSubmit();
      const input = api.preview.mock.calls.at(-1)![0];
      if (boundary === "disabled") await domRender({ disabled: true });
      else if (boundary === "permission") {
        api.history.data!.canManage = false;
        await domRender();
      } else await domRender({ lotId: 402 });
      await React.act(async () => late.resolve(preview(input)));
      expect(summary()).toBeNull();
      expect(api.create).not.toHaveBeenCalled();
      api.history.data!.canManage = true;
      await domRender({ disabled: false });
      if (boundary === "scope") await domClick("转让");
      await domChange("recipient", "202");
      await domChange("percentage", "5");
    }
    await domSubmit();
    expect(summary()).not.toBeNull();
  });
  it("忙碌/inFlight不调用prepare；失败重试复用请求，白名单只读预览错误可见但未知消息不泄露", async () => {
    const prepare = vi.fn(() => true);
    await domPercent({ onBeforeExpand: prepare });
    await domChange("percentage", "5");
    const late = deferred<StockTransferPreview>();
    api.preview.mockReturnValueOnce(late.promise);
    await domSubmit();
    await domClick("转让");
    expect(prepare).toHaveBeenCalledOnce();
    await React.act(async () =>
      late.resolve(preview(api.preview.mock.calls[0][0]))
    );
    api.create.mockRejectedValueOnce(new Error("timeout"));
    await domClick("确认转让");
    expect(domField("percentage").value).toBe("5");
    await domClick("确认转让");
    expect(api.create.mock.calls[0][0]).toEqual(api.create.mock.calls[1][0]);
    expect(uuid).toHaveBeenCalledOnce();
    await domChange("recipient", "202");
    await domChange("percentage", "1");
    const readonlyMessage =
      "此链接仅用于查看新布局，尚未发布保存修复，不会写入正式账目";
    api.preview.mockRejectedValueOnce(new Error(readonlyMessage));
    await domSubmit();
    expect(container.textContent).toContain(readonlyMessage);
    expect(summary()).toBeNull();
    api.preview.mockRejectedValueOnce(new Error("商业强平规则秘密"));
    await domSubmit();
    expect(container.textContent).not.toContain("商业强平规则秘密");
    expect(container.textContent).toContain("预览失败，请核对输入和权限后重试");
  });

  function recipientHolding(
    patch: Partial<StockTransferRecipientHolding> = {}
  ): StockTransferRecipientHolding {
    return {
      id: 11,
      userId: 202,
      remainingQuantity: 65.5,
      entryPrice: 80.12345678,
      startDate: "2026-10-01",
      ...patch,
    };
  }
  const existingRecipient = () =>
    container.querySelector("[data-stock-transfer-recipient-existing]");
  const combinedRecipient = () =>
    container.querySelector("[data-stock-transfer-recipient-combined]");

  it("接收人未选择时不创建原持仓/汇总section，不改变select选项或留隐藏空白", async () => {
    await domRender({
      compact: true,
      totalQuantity: 655,
      availableQuantity: 163.75,
      recipientHoldings: [recipientHolding()],
    });
    expect(existingRecipient()).toBeNull();
    expect(combinedRecipient()).toBeNull();
    await domClick("转让");
    expect(existingRecipient()).toBeNull();
    expect(combinedRecipient()).toBeNull();
    expect(container.textContent).not.toContain("原有持仓（当前批次）");
    expect(container.textContent).not.toContain("接收后汇总（参考）");
    expect(container.textContent).toContain("本次转让");
    expect(
      Array.from(domField("recipient").querySelectorAll("option")).map(
        option => [option.value, option.textContent]
      )
    ).toEqual([
      ["", "请选择其他成员"],
      ["202", "接收乙"],
      ["303", "接收丙"],
    ]);
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("选中已有真实持仓显示精确原数量/比例/个人入场价，而非当前行情价", async () => {
    await domPercent({ recipientHoldings: [recipientHolding()] });
    expect(existingRecipient()?.tagName).toBe("SECTION");
    expect(existingRecipient()?.textContent).toContain("原有持仓（当前批次）");
    expect(existingRecipient()?.textContent).toContain("个人入场价");
    expect(exact("recipient-existing-quantity")).toBe("65.5");
    expect(exact("recipient-existing-percentage")).toBe("10");
    expect(exact("recipient-existing-price")).toBe("80.12345678");
    expect(
      container.querySelector("[data-stock-transfer-recipient-existing-price]")
        ?.textContent
    ).toContain("80.12345678 USDT");
    expect(exact("recipient-existing-cost")).toBe(String(65.5 * 80.12345678));
    expect(combinedRecipient()).not.toBeNull();
    expect(exact("recipient-combined-quantity")).toBe("");
    expect(exact("recipient-combined-price")).toBe("");
    expect(combinedRecipient()?.textContent).toContain(
      "请先填写有效的转让比例"
    );
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("原持仓多段保留每段真实原价/数量/比例/日期，均价仅为额外参考不替代原价", async () => {
    const holdings = [
      recipientHolding({ remainingQuantity: 32.75, entryPrice: 80.12345678 }),
      recipientHolding({
        id: 12,
        remainingQuantity: 65.5,
        entryPrice: 90.87654321,
        startDate: "2026-11-03",
        transferEntryAt: "2026-11-03T02:00:00Z",
      }),
      recipientHolding({ id: 13, userId: 303, entryPrice: 555.12345678 }),
    ];
    await domPercent({ recipientHoldings: holdings });
    expect(existingRecipient()?.textContent).toContain("原参考均价");
    expect(existingRecipient()?.textContent).not.toContain("个人入场价");
    expect(existingRecipient()?.textContent).toContain("保留各段原入场价");
    const segments = Array.from(
      container.querySelectorAll("[data-stock-transfer-recipient-segment]")
    );
    expect(segments).toHaveLength(2);
    holdings.slice(0, 2).forEach((holding, index) => {
      const segment = segments[index];
      expect(
        segment
          .querySelector("[data-stock-transfer-recipient-segment-quantity]")
          ?.getAttribute("data-value-exact")
      ).toBe(String(holding.remainingQuantity));
      expect(
        segment
          .querySelector("[data-stock-transfer-recipient-segment-price]")
          ?.getAttribute("data-value-exact")
      ).toBe(String(holding.entryPrice));
      expect(
        segment
          .querySelector("[data-stock-transfer-recipient-segment-percentage]")
          ?.getAttribute("data-value-exact")
      ).toBe(String((holding.remainingQuantity / 655) * 100));
      expect(segment.textContent).toContain(holding.startDate);
      expect(
        segment
          .querySelector("[data-stock-transfer-recipient-segment-date]")
          ?.parentElement?.classList.contains("col-span-full")
      ).toBe(true);
    });
    expect(segments[1].textContent).toContain(
      "转入生效：2026/11/03 10:00:00（北京时间）"
    );
    expect(existingRecipient()?.textContent).not.toContain("555.12345678");
    expect(exact("recipient-existing-quantity")).toBe(String(32.75 + 65.5));
    expect(api.create).not.toHaveBeenCalled();
  });

  it("同批次已保存holding.segments为权威原持仓，结清段不加入均价，不用父行聚合价格替换分段", async () => {
    await domPercent({
      recipientHoldings: [
        recipientHolding({
          remainingQuantity: 98.25,
          entryPrice: 999,
          segments: [
            {
              id: 21,
              remainingQuantity: 32.75,
              entryPrice: 80.12345678,
              startDate: "2026-10-01",
            },
            {
              id: 22,
              remainingQuantity: 65.5,
              entryPrice: 90.87654321,
              startDate: "2026-11-03",
              transferEntryAt: "2026-11-03T02:00:00Z",
            },
            {
              id: 23,
              remainingQuantity: 0,
              entryPrice: 1234,
              startDate: "2026-09-01",
            },
          ],
        }),
      ],
    });
    expect(
      container.querySelectorAll("[data-stock-transfer-recipient-segment]")
    ).toHaveLength(2);
    expect(exact("recipient-existing-quantity")).toBe("98.25");
    expect(existingRecipient()?.textContent).toContain("80.12345678");
    expect(existingRecipient()?.textContent).toContain("90.87654321");
    expect(existingRecipient()?.textContent).not.toContain("999");
    expect(
      Array.from(
        container.querySelectorAll(
          "[data-stock-transfer-recipient-segment-price]"
        )
      ).map(node => node.getAttribute("data-value-exact"))
    ).toEqual(["80.12345678", "90.87654321"]);
    expect(existingRecipient()?.textContent).not.toContain("2026-09-01");
    expect(api.create).not.toHaveBeenCalled();
  });

  it("真实空持仓明确0数量/0%，原入场价为—而不是行情或批次价格", async () => {
    await domPercent({
      recipientHoldings: [recipientHolding({ userId: 303 })],
    });
    expect(existingRecipient()?.textContent).toContain("当前批次暂无真实持仓");
    expect(exact("recipient-existing-quantity")).toBe("0");
    expect(exact("recipient-existing-percentage")).toBe("0");
    expect(exact("recipient-existing-price")).toBe("");
    expect(
      container.querySelector("[data-stock-transfer-recipient-existing-price]")
        ?.textContent
    ).toContain("— USDT");
    await domChange("percentage", "5");
    await domChange("price", "90.12345678");
    expect(exact("recipient-combined-quantity")).toBe("32.75");
    expect(exact("recipient-combined-percentage")).toBe("5");
    expect(exact("recipient-combined-price")).toBe("90.12345678");
    expect(api.create).not.toHaveBeenCalled();
  });

  it("holdings undefined明确暂不可用，原持仓和接收后字段均不伪造零", async () => {
    await domPercent({ recipientHoldings: undefined });
    await domChange("percentage", "5");
    await domChange("price", "90");
    expect(existingRecipient()?.textContent).toContain("原持仓数据暂不可用");
    expect(existingRecipient()?.textContent).not.toContain("暂无真实持仓");
    for (const marker of [
      "recipient-existing-quantity",
      "recipient-existing-percentage",
      "recipient-existing-price",
      "recipient-combined-quantity",
      "recipient-combined-percentage",
      "recipient-combined-price",
      "recipient-combined-cost",
      "recipient-combined-cny-cost",
    ])
      expect(exact(marker)).toBe("");
    expect(combinedRecipient()?.textContent).toContain("汇总暂无法计算");
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("快速切换接收人立即替换原持仓及汇总，回到未选立即卸载section和旧确认", async () => {
    await domPercent({
      recipientHoldings: [
        recipientHolding(),
        recipientHolding({
          id: 12,
          userId: 303,
          remainingQuantity: 131,
          entryPrice: 30.12345678,
        }),
      ],
    });
    await domChange("percentage", "5");
    await domChange("price", "90");
    await domSubmit();
    expect(summary()).not.toBeNull();
    await domChange("recipient", "303");
    expect(summary()).toBeNull();
    expect(exact("recipient-existing-quantity")).toBe("131");
    expect(exact("recipient-existing-price")).toBe("30.12345678");
    expect(exact("recipient-combined-quantity")).toBe(String(131 + 32.75));
    expect(existingRecipient()?.textContent).not.toContain("80.12345678");
    await domChange("recipient", "202");
    expect(exact("recipient-existing-quantity")).toBe("65.5");
    expect(existingRecipient()?.textContent).not.toContain("30.12345678");
    await domChange("recipient", "");
    expect(existingRecipient()).toBeNull();
    expect(combinedRecipient()).toBeNull();
    expect(api.preview).toHaveBeenCalledOnce();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("比例和新价变化实时汇总数量/比例/成本/八位均价及真实FX，不改原持仓也不写入", async () => {
    await domPercent({ recipientHoldings: [recipientHolding()], cnyRate: 6.7 });
    await domChange("percentage", "5");
    await domChange("price", "90.87654321");
    const quantity = 65.5 + 32.75;
    const cost = 65.5 * 80.12345678 + 32.75 * 90.87654321;
    expect(exact("recipient-combined-quantity")).toBe(String(quantity));
    expect(exact("recipient-combined-percentage")).toBe("15");
    expect(exact("recipient-combined-cost")).toBe(String(cost));
    expect(exact("recipient-combined-price")).toBe(String(cost / quantity));
    // 十进制精确成本×真实FX；不以JS连乘的二进制尾差作显示源。
    expect(exact("recipient-combined-cny-cost")).toBe("55102.76450175725");
    expect(
      container
        .querySelector("[data-stock-transfer-recipient-combined-price]")
        ?.textContent?.trim()
    ).toBe(
      `${(cost / quantity).toLocaleString("zh-CN", { useGrouping: false, maximumFractionDigits: 8 })} USDT`
    );
    expect(
      container
        .querySelector("[data-stock-transfer-recipient-combined-cost]")
        ?.textContent?.trim()
    ).toBe(
      `${cost.toLocaleString("zh-CN", { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`
    );
    await domChange("percentage", "4");
    await domChange("price", "70.12345678");
    const nextQuantity = (655 * 4) / 100;
    const nextCost = 65.5 * 80.12345678 + nextQuantity * 70.12345678;
    expect(exact("recipient-combined-quantity")).toBe(
      String(65.5 + nextQuantity)
    );
    expect(exact("recipient-combined-percentage")).toBe("14");
    expect(exact("recipient-combined-cost")).toBe(String(nextCost));
    expect(exact("recipient-existing-price")).toBe("80.12345678");
    expect(combinedRecipient()?.textContent).toContain(
      "成本基准，不是按市场价计算的市值"
    );
    expect(combinedRecipient()?.textContent).toContain(
      "参考均价仅用于汇总展示，原持仓与本次转入仍分段记账。"
    );
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
    expect(api.history.refetch).not.toHaveBeenCalled();
    expect(props.onTransferred).not.toHaveBeenCalled();
  });

  it("原比例保留小数最多8位且data-value-exact不按整数round", async () => {
    await domPercent({
      recipientHoldings: [
        recipientHolding({ remainingQuantity: 12.12345678, entryPrice: 10 }),
      ],
    });
    const ratio = 1.8509094320610686;
    expect(exact("recipient-existing-percentage")).toBe(String(ratio));
    expect(
      container.querySelector(
        "[data-stock-transfer-recipient-existing-percentage]"
      )?.textContent
    ).toBe(
      `${ratio.toLocaleString("zh-CN", { useGrouping: false, maximumFractionDigits: 8 })}%`
    );
    await domChange("percentage", "5");
    const combined = 6.850909432061068;
    expect(exact("recipient-combined-percentage")).toBe(String(combined));
    expect(
      container.querySelector(
        "[data-stock-transfer-recipient-combined-percentage]"
      )?.textContent
    ).toBe(
      `${combined.toLocaleString("zh-CN", { useGrouping: false, maximumFractionDigits: 8 })}%`
    );
  });

  it("缺真实FX仍显示原币合计成本，人民币—并解释，不估算7.2", async () => {
    await domPercent({
      recipientHoldings: [recipientHolding()],
      cnyRate: null,
    });
    await domChange("percentage", "5");
    await domChange("price", "90");
    expect(exact("recipient-combined-cost")).toBe(
      String(65.5 * 80.12345678 + 32.75 * 90)
    );
    expect(exact("recipient-combined-cny-cost")).toBe("");
    expect(
      container.querySelector(
        "[data-stock-transfer-recipient-combined-cny-cost]"
      )?.textContent
    ).toContain("— CNY");
    expect(combinedRecipient()?.textContent).toContain(
      "缺少现金真实人民币汇率"
    );
    await domRender({ cnyRate: 6.7 });
    expect(exact("recipient-combined-cny-cost")).toBe("54910.429007903");
    expect(api.create).not.toHaveBeenCalled();
  });

  it("真实FX已存在但人民币金额不能安全表示时显示—与计算错误，不误报缺汇率", async () => {
    await domPercent({
      recipientHoldings: [recipientHolding()],
      cnyRate: 6.654,
    });
    await domChange("percentage", "5");
    await domChange("price", "90.87654321");
    expect(exact("recipient-combined-cost")).toBe("8224.2932092175");
    expect(exact("recipient-combined-cny-cost")).toBe("");
    expect(combinedRecipient()?.textContent).toContain(
      "人民币合计成本超出范围或无法安全表示"
    );
    expect(combinedRecipient()?.textContent).not.toContain(
      "缺少现金真实人民币汇率"
    );
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("无总量兼容旧数量模式，只有比例为—，原及合计数量/成本仍可显示", async () => {
    await domRender({
      recipientHoldings: [
        recipientHolding({ remainingQuantity: 3, entryPrice: 10 }),
      ],
      cnyRate: 7,
    });
    await domFill("2");
    await domChange("price", "12");
    expect(exact("recipient-existing-quantity")).toBe("3");
    expect(exact("recipient-existing-percentage")).toBe("");
    expect(exact("recipient-combined-quantity")).toBe("5");
    expect(exact("recipient-combined-percentage")).toBe("");
    expect(exact("recipient-combined-cost")).toBe(String(3 * 10 + 2 * 12));
    expect(exact("recipient-combined-price")).toBe(
      String((3 * 10 + 2 * 12) / (3 + 2))
    );
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("空/无效比例和新价仅清空汇总可计算字段，保留真实原持仓且禁止错误预览", async () => {
    await domPercent({ recipientHoldings: [recipientHolding()] });
    await domChange("percentage", "5");
    await domChange("price", "90");
    for (const input of ["", "1.5", "26"]) {
      await domChange("percentage", input);
      expect(exact("recipient-combined-quantity")).toBe("");
      expect(exact("recipient-combined-price")).toBe("");
      expect(exact("recipient-combined-cost")).toBe("");
      expect(exact("recipient-existing-quantity")).toBe("65.5");
      await domSubmit();
    }
    await domChange("percentage", "5");
    for (const input of ["", "0", "NaN", "90.123456789"]) {
      await domChange("price", input);
      expect(exact("recipient-combined-price")).toBe("");
      expect(exact("recipient-combined-cost")).toBe("");
      expect(exact("recipient-combined-cny-cost")).toBe("");
      expect(exact("recipient-existing-price")).toBe("80.12345678");
      await domSubmit();
    }
    expect(api.preview).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("真实holdings刷新内容使旧服务器preview失效，相同JSON新数组不无谓失效", async () => {
    const holdings = [recipientHolding()];
    await domPercent({ recipientHoldings: holdings });
    await domChange("percentage", "5");
    await domSubmit();
    expect(summary()).not.toBeNull();
    await domRender({
      recipientHoldings: holdings.map(holding => ({ ...holding })),
    });
    expect(summary()).not.toBeNull();
    await domRender({
      recipientHoldings: [recipientHolding({ remainingQuantity: 60 })],
    });
    expect(summary()).toBeNull();
    expect(exact("recipient-existing-quantity")).toBe("60");
    expect(exact("recipient-combined-quantity")).toBe(String(60 + 32.75));
    await domSubmit();
    expect(summary()).not.toBeNull();
    await domRender({
      recipientHoldings: [
        recipientHolding({ remainingQuantity: 60, entryPrice: 79.12345678 }),
      ],
    });
    expect(summary()).toBeNull();
    await domSubmit();
    await domRender({ recipientHoldings: undefined });
    expect(summary()).toBeNull();
    expect(existingRecipient()?.textContent).toContain("原持仓数据暂不可用");
    expect(api.create).not.toHaveBeenCalled();
  });

  it("等待中的服务器preview在原真实持仓刷新后拒绝迟到回执，不形成确认或真实写入", async () => {
    await domPercent({ recipientHoldings: [recipientHolding()] });
    await domChange("percentage", "5");
    const late = deferred<StockTransferPreview>();
    api.preview.mockReturnValueOnce(late.promise);
    await domSubmit();
    const input = api.preview.mock.calls.at(-1)![0];
    await domRender({
      recipientHoldings: [recipientHolding({ startDate: "2026-10-02" })],
    });
    await React.act(async () => late.resolve(preview(input)));
    expect(summary()).toBeNull();
    expect(domButton("转让").disabled).toBe(false);
    expect(api.create).not.toHaveBeenCalled();
    expect(uuid).not.toHaveBeenCalled();
  });

  it("只读和权限边界不因新增持仓展示降级：readonly禁止请求，撤权不泄露摘要", async () => {
    await domPercent({ recipientHoldings: [recipientHolding()] });
    await domChange("percentage", "5");
    await domRender({ disabled: true });
    expect(existingRecipient()).not.toBeNull();
    expect(container.querySelector("fieldset")!.disabled).toBe(true);
    await domSubmit();
    expect(api.preview).not.toHaveBeenCalled();
    api.history.data!.canManage = false;
    await domRender();
    expect(existingRecipient()).toBeNull();
    expect(combinedRecipient()).toBeNull();
    expect(container.querySelector("form")).toBeNull();
    api.query.mockClear();
    api.mutationHooks.mockClear();
    await domRender({ canManage: false });
    expect(api.query).not.toHaveBeenCalled();
    expect(api.mutationHooks).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it.each([320, 375, 430])(
    "%spx窄屏持仓section结构可收缩、日期独占折行且所有值只读不可编辑",
    async width => {
      container.style.width = `${width}px`;
      await domPercent({
        recipientHoldings: [
          recipientHolding({ remainingQuantity: 32.75 }),
          recipientHolding({
            id: 12,
            entryPrice: 90.12345678,
            startDate: "2026-11-03T02:00:00.000Z",
          }),
        ],
      });
      await domChange("percentage", "5");
      const existing = existingRecipient()!;
      const combined = combinedRecipient()!;
      for (const section of [existing, combined]) {
        expect(section.classList.contains("min-w-0")).toBe(true);
        expect(section.classList.contains("max-w-full")).toBe(true);
        expect(section.getAttribute("aria-readonly")).toBe("true");
        expect(
          section.querySelector("input,textarea,select,button")
        ).toBeNull();
        expect(section.querySelector("svg")).toBeNull();
        expect(
          section.querySelector("dl")?.classList.contains("grid-cols-3")
        ).toBe(true);
        Array.from(section.querySelectorAll("dd")).forEach((value) => {
          expect(value.getAttribute("aria-readonly")).toBe("true");
          expect(value.getAttribute("data-readonly")).toBe("true");
          expect(
            `${value.className} ${value.parentElement?.className}`
          ).toContain("[overflow-wrap:anywhere]");
        });
      }
      expect(domField("recipient").parentElement?.nextElementSibling).toBe(
        existing
      );
      const market = container
        .querySelector("[data-stock-transfer-market-value]")!
        .closest('[aria-label="转让数量与市值（只读）"]')!;
      expect(market.nextElementSibling).toBe(combined);
      expect(combined.nextElementSibling?.textContent).toContain("确认时生效");
      expect(container.innerHTML).not.toMatch(
        /overflow-x-auto|min-w-\[|whitespace-nowrap[^>]*data-stock-transfer-recipient/
      );
      expect(api.preview).not.toHaveBeenCalled();
      expect(api.create).not.toHaveBeenCalled();
    }
  );
});
