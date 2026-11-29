import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FormEvent, ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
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
  await click("转让 ▾");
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
    await click("转让 ▴");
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
  it("空历史不造记录，最近记录仅展示10条", () => {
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
    expect(button("转让 ▴").props.disabled).toBe(true);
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
