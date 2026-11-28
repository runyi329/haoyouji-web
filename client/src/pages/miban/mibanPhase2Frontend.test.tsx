import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { settlementSaveRuleSchema } from "@shared/miban-settlement";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import type {
  SettlementDetailDTO,
  SettlementPageDTO,
  SettlementRuleDTO,
} from "@shared/miban-settlement";
import type {
  MibanNotificationPageDTO,
  MibanOperationsCycleResult,
  MibanReminderRuleDTO,
  MibanTaskDTO,
  MibanTaskDetailDTO,
  MibanTaskPageDTO,
  MibanOperationLink,
} from "@shared/miban-operations";

type Query<T> = {
  data?: T;
  error?: Error;
  isSuccess: boolean;
  isFetching: boolean;
  refetch: () => Promise<{ data?: T; error?: Error }>;
};
type Identity = {
  isSuccess: boolean;
  isFetching: boolean;
  error?: Error | null;
  data?: { id: number; role: string };
};
type IdentityOptions = {
  enabled?: boolean;
  retry?: false;
  refetchOnMount?: false;
  staleTime?: number;
  refetchOnWindowFocus?: boolean;
};
const fake = vi.hoisted(() => ({
  useIdentityLifecycle: null as
    | ((options?: IdentityOptions) => Identity)
    | null,
  identity: {
    isSuccess: true,
    isFetching: false,
    data: { id: 11, role: "super_admin" },
  } as Identity,
  settlement: {} as Query<SettlementPageDTO>,
  detail: {} as Query<SettlementDetailDTO>,
  rule: {} as Query<SettlementRuleDTO>,
  tasks: {} as Query<MibanTaskPageDTO>,
  taskDetail: {} as Query<MibanTaskDetailDTO>,
  reminder: {} as Query<MibanReminderRuleDTO>,
  notifications: {} as Query<MibanNotificationPageDTO>,
  queries: vi.fn<(name: string, input: unknown, options?: unknown) => void>(),
  saveRule: vi.fn<(input: unknown) => Promise<SettlementRuleDTO>>(),
  review: vi.fn<(input: unknown) => Promise<SettlementDetailDTO>>(),
  register: vi.fn<(input: unknown) => Promise<SettlementDetailDTO>>(),
  take: vi.fn<(input: unknown) => Promise<MibanTaskDTO>>(),
  saveReminder: vi.fn<(input: unknown) => Promise<MibanReminderRuleDTO>>(),
  refresh: vi.fn<(input: unknown) => Promise<MibanOperationsCycleResult>>(),
  retry: vi.fn<(input: unknown) => Promise<MibanOperationsCycleResult>>(),
  markRead:
    vi.fn<
      (input: unknown) => Promise<{ notificationId: string; readAt: number }>
    >(),
}));
vi.mock("@/lib/trpc", () => {
  const query = <T,>(name: string, result: () => Query<T>) => ({
    useQuery: (input: unknown, options?: unknown) => {
      fake.queries(name, input, options);
      return result();
    },
  });
  const mutation = <T,>(execute: (input: unknown) => Promise<T>) => ({
    useMutation: () => ({ isPending: false, mutateAsync: execute }),
  });
  return {
    trpc: {
      auth: {
        me: {
          useQuery: (input: unknown, options?: IdentityOptions) => {
            fake.queries("auth", input, options);
            if (fake.useIdentityLifecycle)
              return fake.useIdentityLifecycle(options);
            return fake.identity;
          },
        },
      },
      mibanSettlement: {
        adminList: query("adminList", () => fake.settlement),
        myList: query("myList", () => fake.settlement),
        adminDetail: query("adminDetail", () => fake.detail),
        myDetail: query("myDetail", () => fake.detail),
        adminGetRule: query("adminGetRule", () => fake.rule),
        adminSaveRule: mutation(fake.saveRule),
        adminReview: mutation(fake.review),
        adminRegisterExternalPayment: mutation(fake.register),
      },
      mibanOperations: {
        adminTasks: query("adminTasks", () => fake.tasks),
        myTasks: query("myTasks", () => fake.tasks),
        adminTaskDetail: query("adminTaskDetail", () => fake.taskDetail),
        myTaskDetail: query("myTaskDetail", () => fake.taskDetail),
        adminReminderRule: query("adminReminderRule", () => fake.reminder),
        adminSaveReminderRule: mutation(fake.saveReminder),
        adminTakeTask: mutation(fake.take),
        adminRefresh: mutation(fake.refresh),
        adminRetryNotifications: mutation(fake.retry),
        notifications: query("notifications", () => fake.notifications),
        markRead: mutation(fake.markRead),
      },
    },
  };
});
import { trpc } from "@/lib/trpc";
import MibanSettlementPanel from "./MibanSettlementPanel";
import MibanOperationsPanel from "./MibanOperationsPanel";
import MibanNotificationInbox from "./MibanNotificationInbox";
import { phase2SafeOperationLink } from "./mibanPhase2Ui";

function query<T>(data: T): Query<T> {
  return {
    data,
    isSuccess: true,
    isFetching: false,
    refetch: vi.fn(async () => ({ data })),
  };
}
const settlement = (
  patch: Partial<SettlementDetailDTO> = {}
): SettlementDetailDTO => ({
  id: 19,
  orderId: 81,
  orderNo: "U-ISOLATED-MB81",
  supplierId: 7,
  seller: {
    legalName: "隔离夹具商家",
    entityType: "company",
    profileVersion: 2,
    source: "snapshot",
  },
  status: "pending_settlement",
  statusLabel: "待结算",
  version: 3,
  assets: [
    {
      assetCode: "BTC",
      received: "0.000000000000000001",
      refunded: "0",
      fee: "0",
      payable: "0.000000000000000001",
      referenceCny: "0.0000001",
      paymentEntryId: "fixture-btc-1",
      refundEntryId: null,
    },
    {
      assetCode: "USDT",
      received: "9007199254740993.123456789012345678",
      refunded: "0",
      fee: "0",
      payable: "9007199254740993.123456789012345678",
      referenceCny: "22.00",
      paymentEntryId: "fixture-usdt-1",
      refundEntryId: null,
    },
  ],
  originalCny: "28",
  saleCny: "22",
  discountCny: "6",
  discountBearer: null,
  rule: null,
  eligibleAt: null,
  reviewReasons: [],
  externalPayment: null,
  recoveryRequired: false,
  recoveryAssets: [],
  createdAt: "2026-11-28T02:00:00Z",
  updatedAt: "2026-11-28T02:00:00Z",
  readOnly: false,
  audits: [],
  ...patch,
});
const task = (patch: Partial<MibanTaskDTO> = {}): MibanTaskDTO => ({
  id: "fixture-task-1",
  orderId: 81,
  orderNo: "U-ISOLATED-MB81",
  supplierId: 7,
  caseId: null,
  category: "shipping",
  title: "隔离夹具待发货",
  status: "open",
  audience: "platform",
  assigneeId: null,
  version: 4,
  createdAt: 1795831200000,
  updatedAt: 1795831200000,
  reminder: { configured: false, overdue: false, thresholdHours: null },
  link: { target: "admin_orders", orderId: 81, caseId: null, supplierId: 7 },
  ...patch,
});
let container: HTMLDivElement;
let root: Root;
async function render(node: ReactNode) {
  await act(async () => root.render(node));
}
function button(text: string) {
  const found = Array.from(container.querySelectorAll("button")).find(
    element => element.textContent === text
  );
  expect(found, text).toBeDefined();
  return found!;
}
async function click(text: string) {
  await act(async () => button(text).click());
}
async function type(label: string, value: string) {
  const element = container.querySelector<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >(`[aria-label="${label}"]`);
  expect(element, label).not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(element!),
    "value"
  )?.set;
  expect(setter).toBeDefined();
  await act(async () => {
    setter!.call(element, value);
    element!.dispatchEvent(
      new Event(element!.tagName === "SELECT" ? "change" : "input", {
        bubbles: true,
      })
    );
  });
}
async function submitForm(selector = "form") {
  await act(async () =>
    container
      .querySelector(selector)!
      .closest("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
  );
}
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function body(
  fn: { mock: { calls: Array<[unknown]> } },
  index = 0
): Record<string, unknown> {
  const value = fn.mock.calls[index][0];
  expect(typeof value).toBe("object");
  return value as Record<string, unknown>;
}

beforeEach(() => {
  vi.clearAllMocks();
  const history = { data: [], isSuccess: true, isFetchedAfterMount: true, isFetching: false, error: undefined, refetch: vi.fn(async () => ({ data: [] })) };
  const receipt = { data: undefined, isSuccess: false, isFetching: false, error: undefined, refetch: vi.fn(async () => ({ data: undefined })) };
  Object.assign(trpc, { mibanD21: { policyHistory: { useQuery: () => history }, policyResult: { useQuery: () => receipt }, savePolicy: { useMutation: () => ({ isPending: false, mutateAsync: vi.fn(async () => { throw new Error("取消政策写入未设定I/O回执"); }) }) } } });
  fake.useIdentityLifecycle = null;
  fake.identity = {
    isSuccess: true,
    isFetching: false,
    data: { id: 11, role: "super_admin" },
  };
  fake.settlement = query({
    items: [settlement()],
    page: 1,
    pageSize: 20,
    total: 1,
  });
  fake.detail = query(settlement());
  fake.rule = query({ supplierId: 7, version: 0, rule: null, savedAt: null });
  fake.tasks = query({ items: [task()], page: 1, pageSize: 20, total: 1 });
  fake.taskDetail = query({ task: task(), audits: [] });
  fake.reminder = query({
    version: 0,
    shippingHours: null,
    aftersaleHours: null,
    disclaimer:
      "平台内部提醒规则，不是法律时限，不会自动退款；未配置时不判定超时",
  });
  fake.notifications = query({
    items: [
      {
        id: "fixture-note-1",
        orderId: 81,
        orderNo: "U-ISOLATED-MB81",
        eventType: "order_updated",
        title: "隔离夹具通知",
        createdAt: 1795831200000,
        readAt: null,
        delivery: "inbox_stored",
        link: {
          target: "buyer_orders",
          orderId: 81,
          caseId: null,
          supplierId: 7,
        },
      },
    ],
    page: 1,
    pageSize: 20,
    total: 1,
  });
  fake.review.mockResolvedValue(settlement());
  fake.register.mockResolvedValue(settlement());
  fake.saveRule.mockResolvedValue({
    supplierId: 7,
    version: 1,
    rule: null,
    savedAt: null,
  });
  fake.take.mockResolvedValue(task({ assigneeId: 11, version: 5 }));
  fake.saveReminder.mockResolvedValue({
    version: 1,
    shippingHours: null,
    aftersaleHours: null,
    disclaimer: "内部提醒",
  });
  fake.refresh.mockResolvedValue({
    scanned: 1,
    delivered: 1,
    failed: 0,
    skipped: 0,
    nextCursor: 81,
  });
  fake.retry.mockResolvedValue({
    scanned: 0,
    delivered: 0,
    failed: 0,
    skipped: 0,
    nextCursor: 81,
  });
  fake.markRead.mockResolvedValue({
    notificationId: "fixture-note-1",
    readAt: 1795831200001,
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("U identity guards — isolated fake hooks, no server or database", () => {
  it.each(["settlement", "tasks", "inbox"])(
    "%s ready=false does not mount data hooks or expose cached private data",
    async kind => {
      const props = { mode: "platform" as const, ready: false, actorId: 11 };
      await render(
        kind === "settlement" ? (
          <MibanSettlementPanel {...props} />
        ) : kind === "tasks" ? (
          <MibanOperationsPanel {...props} />
        ) : (
          <MibanNotificationInbox {...props} />
        )
      );
      expect(fake.queries.mock.calls.map(call => call[0])).toEqual(["auth"]);
      expect(fake.queries).toHaveBeenCalledWith(
        "auth",
        undefined,
        expect.objectContaining({ enabled: false })
      );
      expect(container.textContent).not.toContain("U-ISOLATED");
      expect(container.textContent).toContain("确认完成前不请求");
    }
  );
  it("mismatched actor, non-current platform role or identity refresh cannot mount data hooks", async () => {
    fake.identity.data = { id: 12, role: "super_admin" };
    await render(<MibanSettlementPanel mode="platform" ready actorId={11} />);
    expect(fake.queries.mock.calls.every(call => call[0] === "auth")).toBe(
      true
    );
    fake.identity.data = { id: 11, role: "user" };
    await render(<MibanOperationsPanel mode="platform" ready actorId={11} />);
    fake.identity.isFetching = true;
    await render(<MibanNotificationInbox mode="self" ready actorId={11} />);
    expect(fake.queries.mock.calls.every(call => call[0] === "auth")).toBe(
      true
    );
  });
  it("revoked ready immediately clears old notification content", async () => {
    await render(<MibanNotificationInbox mode="self" ready actorId={11} />);
    expect(container.textContent).toContain("隔离夹具通知");
    await render(
      <MibanNotificationInbox mode="self" ready={false} actorId={11} />
    );
    expect(container.textContent).not.toContain("隔离夹具通知");
    expect(container.textContent).not.toContain("U-ISOLATED");
  });
  it("supplier switch blocks the old notification body and mark-read, not just its link", async () => {
    const base = fake.notifications.data!.items[0];
    fake.notifications = query({ items: [{ ...base, link: { target: "supplier_orders", orderId: 81, supplierId: 7, caseId: null } }], page: 1, pageSize: 20, total: 1 });
    await render(<MibanNotificationInbox mode="supplier" supplierId={7} actorId={11} ready />);
    expect(container.textContent).toContain("隔离夹具通知");
    await render(<MibanNotificationInbox mode="supplier" supplierId={8} actorId={11} ready />);
    expect(container.textContent).not.toContain("隔离夹具通知");
    expect(container.textContent).not.toContain("U-ISOLATED-MB81");
    expect(container.textContent).not.toContain("标记本人已读");
    expect(fake.markRead).not.toHaveBeenCalled();
  });
  it("supplier null link lacks independently verifiable scope and fails closed", async () => {
    const base = fake.notifications.data!.items[0];
    fake.notifications = query({ items: [{ ...base, link: null }], page: 1, pageSize: 20, total: 1 });
    await render(<MibanNotificationInbox mode="supplier" supplierId={7} actorId={11} ready />);
    expect(container.textContent).toContain("无法核验商家范围");
    expect(container.textContent).not.toContain("隔离夹具通知");
    expect(container.textContent).not.toContain("U-ISOLATED-MB81");
    expect(fake.markRead).not.toHaveBeenCalled();
  });
  it("known same-scope link with a different order ID blocks the notification body", async () => {
    const base = fake.notifications.data!.items[0];
    fake.notifications = query({ items: [{ ...base, link: { target: "supplier_orders", orderId: 82, supplierId: 7, caseId: null } }], page: 1, pageSize: 20, total: 1 });
    await render(<MibanNotificationInbox mode="supplier" supplierId={7} actorId={11} ready />);
    expect(container.textContent).not.toContain("隔离夹具通知");
    expect(container.textContent).not.toContain("标记本人已读");
    expect(fake.markRead).not.toHaveBeenCalled();
  });
  it("actor change hides old data and drops a late mutation callback", async () => {
    let finish: (value: {
      notificationId: string;
      readAt: number;
    }) => void = () => {
      throw new Error("not initialized");
    };
    fake.markRead.mockImplementation(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    );
    const changed = vi.fn();
    await render(
      <MibanNotificationInbox
        mode="self"
        ready
        actorId={11}
        onChanged={changed}
      />
    );
    await click("标记本人已读");
    await render(
      <MibanNotificationInbox
        mode="self"
        ready
        actorId={12}
        onChanged={changed}
      />
    );
    await act(async () =>
      finish({ notificationId: "fixture-note-1", readAt: 99 })
    );
    expect(changed).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("隔离夹具通知");
    expect(container.textContent).not.toContain("已标记");
  });
});

describe("U settlement amounts, exact schema and versioned evidence", () => {
  it("supplier only enables exact supplier read endpoint; assets one row each without currency sum", async () => {
    await render(
      <MibanSettlementPanel mode="supplier" supplierId={7} actorId={11} ready />
    );
    expect(fake.queries).toHaveBeenCalledWith(
      "myList",
      expect.objectContaining({ supplierId: 7 }),
      expect.objectContaining({ enabled: true })
    );
    expect(fake.queries).toHaveBeenCalledWith(
      "adminList",
      expect.anything(),
      expect.objectContaining({ enabled: false })
    );
    expect(container.querySelectorAll("[data-native-asset]")).toHaveLength(2);
    expect(container.textContent).toContain(
      "9007199254740993.123456789012345678 USDT"
    );
    expect(container.textContent).toContain("0.000000000000000001 BTC");
    expect(container.textContent).toContain("非人民币实收");
    expect(container.textContent).not.toContain("CNY余额");
    await click("读取详情 / 合同快照");
    expect(container.textContent).toContain("当前账本只读");
    expect(container.querySelector("textarea")).toBeNull();
  });
  it("query failure hides stale money and differs from genuinely empty results", async () => {
    fake.settlement.error = new Error("新表尚未部署");
    await render(
      <MibanSettlementPanel mode="platform" actorId={11} ready readonly />
    );
    expect(container.textContent).toContain("读取失败");
    expect(container.textContent).not.toContain("9007199254740993");
    expect(container.textContent).not.toContain("暂无已创建账本");
    fake.settlement = query({ items: [], page: 1, pageSize: 20, total: 0 });
    await render(
      <MibanSettlementPanel mode="platform" actorId={11} ready readonly />
    );
    expect(container.textContent).toContain("当前筛选暂无已创建账本");
  });
  it("unconfigured rule editor starts blank, validates explicit fields and retries same UUID with retained input", async () => {
    await render(
      <MibanSettlementPanel mode="platform" supplierId={7} actorId={11} ready />
    );
    expect(container.textContent).toContain("尚未配置合同规则");
    await click("显式录入合同规则");
    expect(
      container.querySelector<HTMLInputElement>('[aria-label="合同费率"]')!
        .value
    ).toBe("");
    expect(
      container.querySelector<HTMLInputElement>('[aria-label="合同延迟天数"]')!
        .value
    ).toBe("");
    await submitForm();
    expect(fake.saveRule).not.toHaveBeenCalled();
    await type("合同费率", "0.02");
    await type("优惠承担方", "supplier");
    await type("结算起算条件", "receipt_confirmed");
    await type("合同延迟天数", "5");
    await type("合同证据内部引用", "fixture-contract-1");
    await type("规则核验说明", "仅隔离测试规则");
    // TEST-only synthetic evidence; no real contract, approval or payable is created.
    await type("核对合同类型", "net_received_no_topup");
    await type("实际合同核对时间", "2026-11-28T10:00");
    await type("签署合同真实证据引用", "TEST-only-synthetic-signed-contract");
    await type("商家明确同意证据引用", "TEST-only-synthetic-supplier-acceptance");
    await type("当前商家资金负责人用户ID", "71");
    await type("当前平台督办人用户ID", "11");
    await type("运费、佣金差额与待扣回责任留证引用", "TEST-only-synthetic-responsibility");
    await type("买家反馈间隔（小时，非退款截止）", "24");
    await type("运费责任", "supplier");
    await type("已付佣金差额责任", "supplier");
    await type("外付后待扣回责任", "supplier");
    fake.saveRule.mockRejectedValueOnce(new Error("隔离网络失败"));
    await submitForm();
    expect(
      container.querySelector<HTMLInputElement>('[aria-label="合同费率"]')!
        .value
    ).toBe("0.02");
    expect(container.textContent).toContain("隔离网络失败");
    const first = body(fake.saveRule);
    expect(settlementSaveRuleSchema.safeParse(first).success).toBe(true);
    expect(first).toMatchObject({
      supplierId: 7,
      expectedVersion: 0,
      rule: {
        feeRate: "0.02",
        delayDays: 5,
        discountBearer: "supplier",
        settlementTrigger: "receipt_confirmed",
        feeBase: "net_native_received",
        discountTreatment: "included_in_sale_price_no_extra_payable",
      },
    });
    expect(first.requestId).toMatch(uuidPattern);
    await submitForm();
    expect(body(fake.saveRule, 1).requestId).toBe(first.requestId);
  });
  it("review conflict disables retry until explicit refresh, keeps evidence, uses actual version+UUID", async () => {
    fake.review.mockRejectedValueOnce(new Error("版本冲突"));
    await render(
      <MibanSettlementPanel
        mode="platform"
        actorId={11}
        ready
        readonly={false}
      />
    );
    await click("读取详情 / 合同快照");
    await type("账本 19 证据引用", "fixture-evidence");
    await type("账本 19 核验说明", "隔离核验");
    await click("确认可靠快照");
    expect(body(fake.review)).toMatchObject({
      id: 19,
      expectedVersion: 3,
      action: "confirm_snapshot",
      evidenceReference: "fixture-evidence",
      note: "隔离核验",
    });
    expect(body(fake.review).requestId).toMatch(uuidPattern);
    expect(container.textContent).toContain("请先刷新");
    expect(button("确认可靠快照").disabled).toBe(true);
    expect(
      container.querySelector<HTMLInputElement>(
        '[aria-label="账本 19 证据引用"]'
      )!.value
    ).toBe("fixture-evidence");
    fake.detail.data = settlement({ version: 4 });
    fake.detail.refetch = vi.fn(async () => ({ data: fake.detail.data }));
    await click("刷新账本版本并保留输入");
    await click("确认可靠快照");
    expect(body(fake.review, 1).expectedVersion).toBe(4);
    expect(body(fake.review, 1).requestId).not.toBe(
      body(fake.review).requestId
    );
  });
  it("external payment registration takes exact native amounts, requires ISO time/evidence and says no channel verification", async () => {
    await render(<MibanSettlementPanel mode="platform" actorId={11} ready />);
    await click("读取详情 / 合同快照");
    await click("登记线下付款证据（非系统打款）");
    expect(fake.register).not.toHaveBeenCalled();
    await type("账本 19 证据引用", "fixture-payment-evidence");
    await type("账本 19 核验说明", "隔离线下付款登记");
    await type("账本 19 线下付款时间", "2026-11-28T15:00:00+08:00");
    await click("登记线下付款证据（非系统打款）");
    expect(body(fake.register)).toMatchObject({
      expectedVersion: 3,
      assets: [
        { assetCode: "BTC", amount: "0.000000000000000001" },
        { assetCode: "USDT", amount: "9007199254740993.123456789012345678" },
      ],
    });
    expect(container.textContent).toContain("未核验渠道到账");
    expect(container.textContent).not.toContain("已到账");
    expect(container.querySelector('input[type="number"]')).toBeNull();
  });
  it("supplier identity change resets detail and note state instead of keeping the previous supplier draft", async () => {
    await render(
      <MibanSettlementPanel mode="platform" supplierId={7} actorId={11} ready />
    );
    await click("显式录入合同规则");
    await type("合同费率", "0.02");
    fake.rule = query({ supplierId: 8, version: 0, rule: null, savedAt: null });
    fake.settlement = query({
      items: [settlement({ supplierId: 8 })],
      page: 1,
      pageSize: 20,
      total: 1,
    });
    await render(
      <MibanSettlementPanel mode="platform" supplierId={8} actorId={11} ready />
    );
    expect(container.querySelector('[aria-label="合同费率"]')).toBeNull();
    expect(container.textContent).toContain("商家 8");
  });
  it("recorded external evidence and refunded recovery remain visible as non-automatic money movements", async () => {
    const dto = settlement({
      status: "refunded",
      statusLabel: "已退款",
      recoveryRequired: true,
      recoveryAssets: [{ assetCode: "BTC", amount: "0.000000000000000001" }],
      externalPayment: {
        label: "已登记线下付款（非系统打款、未经渠道到账核验）",
        evidenceReference: "fixture-external",
        note: "仅夹具",
        paidAt: "2026-11-28T02:00:00Z",
        recordedAt: "2026-11-28T02:00:00Z",
        recordedBy: 11,
        assets: [{ assetCode: "BTC", amount: "0.000000000000000001" }],
      },
    });
    fake.settlement = query({ items: [dto], page: 1, pageSize: 20, total: 1 });
    await render(
      <MibanSettlementPanel mode="supplier" supplierId={7} actorId={11} ready />
    );
    expect(container.textContent).toContain("未经渠道到账核验");
    expect(container.textContent).toContain("待扣回");
    expect(container.textContent).toContain("不会自动扣回资金");
  });
});

describe("U operations and safe navigation", () => {
  it("supplier enables myTasks only, hides platform categories and has no quick fulfillment/refund actions", async () => {
    fake.tasks = query({
      items: [
        task({
          audience: "supplier",
          link: {
            target: "supplier_orders",
            orderId: 81,
            caseId: null,
            supplierId: 7,
          },
        }),
      ],
      page: 1,
      pageSize: 20,
      total: 1,
    });
    await render(
      <MibanOperationsPanel mode="supplier" supplierId={7} actorId={11} ready />
    );
    expect(fake.queries).toHaveBeenCalledWith(
      "myTasks",
      expect.objectContaining({ supplierId: 7, status: "open" }),
      expect.objectContaining({ enabled: true })
    );
    expect(container.querySelector('option[value="intervention"]')).toBeNull();
    expect(container.textContent).toContain("内部提醒未配置，不判定超时");
    expect(container.querySelector("textarea")).toBeNull();
    expect(fake.refresh).not.toHaveBeenCalled();
  });
  it("safe link descriptors reject wrong supplier/platform targets; host callback gets only allow-listed descriptor", async () => {
    const supplierScope = {
      mode: "supplier" as const,
      actorId: 11,
      supplierId: 7,
      ready: true,
    };
    expect(
      phase2SafeOperationLink(
        { target: "supplier_orders", orderId: 81, caseId: null, supplierId: 8 },
        supplierScope
      )
    ).toBeNull();
    expect(
      phase2SafeOperationLink(
        { target: "admin_aftersale", orderId: 81, caseId: 1, supplierId: 7 },
        supplierScope
      )
    ).toBeNull();
    const navigate = vi.fn<(link: MibanOperationLink) => void>();
    await render(
      <MibanOperationsPanel
        mode="platform"
        ready
        actorId={11}
        readonly
        onNavigate={navigate}
      />
    );
    await click("前往现有订单页");
    expect(navigate).toHaveBeenCalledWith({
      target: "admin_orders",
      orderId: 81,
      caseId: null,
      supplierId: 7,
    });
    expect(container.textContent).toContain("待接手");
  });
  it("platform take uses version+UUID, keeps note and same UUID on failed retry, synchronous double submit executes once", async () => {
    await render(<MibanOperationsPanel mode="platform" ready actorId={11} />);
    await click("读取待办详情");
    await type("任务 fixture-task-1 接手说明", "隔离本人接手");
    fake.take.mockRejectedValueOnce(new Error("隔离网络失败"));
    await submitForm('textarea[aria-label="任务 fixture-task-1 接手说明"]');
    expect(body(fake.take)).toMatchObject({
      taskId: "fixture-task-1",
      expectedVersion: 4,
      note: "隔离本人接手",
    });
    expect(
      container.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="任务 fixture-task-1 接手说明"]'
      )!.value
    ).toBe("隔离本人接手");
    let finish: (value: MibanTaskDTO) => void = () => {
      throw new Error("not initialized");
    };
    fake.take.mockImplementation(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    );
    await act(async () => {
      const form = container
        .querySelector('textarea[aria-label="任务 fixture-task-1 接手说明"]')!
        .closest("form")!;
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });
    expect(fake.take).toHaveBeenCalledTimes(2);
    expect(body(fake.take, 1).requestId).toBe(body(fake.take).requestId);
    await act(async () => finish(task({ assigneeId: 11 })));
    expect(container.textContent).toContain("争议没有自动关闭");
  });
  it("platform intervention task has no supplier operation link even if a stale descriptor is returned", async () => {
    fake.tasks = query({
      items: [
        task({
          category: "intervention",
          audience: "platform",
          link: {
            target: "supplier_aftersale",
            orderId: 81,
            caseId: 3,
            supplierId: 7,
          },
        }),
      ],
      page: 1,
      pageSize: 20,
      total: 1,
    });
    await render(
      <MibanOperationsPanel
        mode="supplier"
        supplierId={7}
        ready
        actorId={11}
        onNavigate={vi.fn()}
      />
    );
    expect(container.textContent).toContain("平台介入由平台处理");
    expect(container.textContent).not.toContain("前往现有售后页");
  });
  it("manual finite compensation reports failed counts honestly and never says automatic production delivery", async () => {
    fake.refresh.mockResolvedValue({
      scanned: 5,
      delivered: 2,
      failed: 1,
      skipped: 2,
      nextCursor: 81,
    });
    await render(<MibanOperationsPanel mode="platform" ready actorId={11} />);
    await click("受控刷新");
    expect(fake.refresh).toHaveBeenCalledWith({ limit: 100 });
    expect(container.textContent).toContain("写入收件箱 2，失败 1");
    expect(container.textContent).toContain("未部署不能声称生产自动运行");
  });
  it("reminder defaults are null; explicit settings validate hours and preserve retry request ID", async () => {
    await render(<MibanOperationsPanel mode="platform" ready actorId={11} />);
    await click("显式配置内部提醒");
    expect(
      container.querySelector<HTMLInputElement>(
        '[aria-label="发货内部提醒小时数"]'
      )!.value
    ).toBe("");
    await type("发货内部提醒小时数", "0");
    await submitForm();
    expect(fake.saveReminder).not.toHaveBeenCalled();
    await type("发货内部提醒小时数", "24");
    fake.saveReminder.mockRejectedValueOnce(new Error("隔离失败"));
    await submitForm();
    await submitForm();
    expect(body(fake.saveReminder)).toMatchObject({
      expectedVersion: 0,
      shippingHours: 24,
      aftersaleHours: null,
    });
    expect(body(fake.saveReminder, 1).requestId).toBe(
      body(fake.saveReminder).requestId
    );
    expect(container.textContent).toContain("不是法律时限");
  });
});

describe("U inbox truthful delivery and authorization", () => {
  it("buyer only gets own audience and naturally-idempotent markRead has no spoofed actor/version/UUID", async () => {
    await render(<MibanNotificationInbox mode="self" ready actorId={11} />);
    expect(fake.queries).toHaveBeenCalledWith(
      "notifications",
      { audience: "buyer", page: 1, pageSize: 20, unreadOnly: false },
      expect.objectContaining({ enabled: true })
    );
    expect(container.textContent).toContain("写入本人站内收件箱");
    expect(container.textContent).toContain("未读");
    await click("标记本人已读");
    expect(body(fake.markRead)).toEqual({
      notificationId: "fixture-note-1",
      audience: "buyer",
    });
    expect(container.textContent).toContain("不代表订单、售后或款项处理成功");
  });
  it("markRead failed retry and double-click do not falsely mark a message read", async () => {
    fake.notifications.data!.items[0].link = { target: "supplier_orders", orderId: 81, supplierId: 7, caseId: null };
    fake.markRead.mockRejectedValueOnce(new Error("隔离网络失败"));
    await render(
      <MibanNotificationInbox
        mode="supplier"
        supplierId={7}
        ready
        actorId={11}
      />
    );
    await click("标记本人已读");
    expect(container.textContent).toContain("未标记成功");
    expect(body(fake.markRead)).toEqual({
      notificationId: "fixture-note-1",
      audience: "supplier",
      supplierId: 7,
    });
    let finish: (value: {
      notificationId: string;
      readAt: number;
    }) => void = () => {
      throw new Error("not initialized");
    };
    fake.markRead.mockImplementation(
      () =>
        new Promise(resolve => {
          finish = resolve;
        })
    );
    await act(async () => {
      button("标记本人已读").click();
      button("标记本人已读").click();
    });
    expect(fake.markRead).toHaveBeenCalledTimes(2);
    await act(async () =>
      finish({ notificationId: "fixture-note-1", readAt: 99 })
    );
  });
  it("current authorization failure immediately clears notification title/order and disables further reads", async () => {
    fake.markRead.mockRejectedValue(new Error("当前授权失效，已撤权"));
    await render(<MibanNotificationInbox mode="self" ready actorId={11} />);
    await click("标记本人已读");
    expect(container.textContent).toContain("已清屏");
    expect(container.textContent).not.toContain("隔离夹具通知");
    expect(container.textContent).not.toContain("U-ISOLATED");
  });
  it("query failure never renders cached notification; readonly hides mutation and no images/avatars are added", async () => {
    fake.notifications.error = new Error("收件箱读取失败");
    await render(<MibanNotificationInbox mode="self" ready actorId={11} />);
    expect(container.textContent).not.toContain("隔离夹具通知");
    expect(container.textContent).toContain("不会把读取失败当作无记录");
    fake.notifications.error = undefined;
    await render(
      <MibanNotificationInbox mode="self" ready actorId={11} readonly />
    );
    expect(container.textContent).toContain("当前为只读模式");
    expect(container.querySelector("button")!.textContent).not.toBe(
      "标记本人已读"
    );
    for (const file of [
      "./MibanSettlementPanel.tsx",
      "./MibanOperationsPanel.tsx",
      "./MibanNotificationInbox.tsx",
    ]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source).not.toMatch(/\bany\b|<img|Avatar|setInterval/);
      expect(source).toContain("trpc.");
    }
  });
});

describe("U fail-closed scope regression additions", () => {
  it.each(["settlement", "tasks", "inbox"])(
    "%s actual auth.me role refresh/revocation clears mounted content",
    async kind => {
      if (kind === "inbox") fake.notifications.data!.items[0].link = { target: "admin_orders", orderId: 81, supplierId: 7, caseId: null };
      const node = () =>
        kind === "settlement" ? (
          <MibanSettlementPanel mode="platform" ready actorId={11} readonly />
        ) : kind === "tasks" ? (
          <MibanOperationsPanel mode="platform" ready actorId={11} readonly />
        ) : (
          <MibanNotificationInbox mode="platform" ready actorId={11} />
        );
      await render(node());
      expect(container.textContent).toContain("U-ISOLATED-MB81");
      fake.identity.isFetching = true;
      await render(node());
      expect(container.textContent).not.toContain("U-ISOLATED-MB81");
      fake.identity.isFetching = false;
      fake.identity.data = { id: 11, role: "user" };
      await render(node());
      expect(container.textContent).not.toContain("U-ISOLATED-MB81");
    }
  );
  it("old-supplier settlement result is never rendered on a new supplier key", async () => {
    await render(
      <MibanSettlementPanel mode="supplier" supplierId={7} ready actorId={11} />
    );
    expect(container.textContent).toContain("U-ISOLATED-MB81");
    await render(
      <MibanSettlementPanel mode="supplier" supplierId={8} ready actorId={11} />
    );
    expect(container.textContent).toContain("作用域不一致");
    expect(container.textContent).not.toContain("U-ISOLATED-MB81");
    expect(container.textContent).not.toContain("9007199254740993");
  });
  it("old-supplier task result is never rendered on a new supplier key", async () => {
    fake.tasks = query({
      items: [task({ audience: "supplier" })],
      page: 1,
      pageSize: 20,
      total: 1,
    });
    await render(
      <MibanOperationsPanel mode="supplier" supplierId={7} ready actorId={11} />
    );
    expect(container.textContent).toContain("U-ISOLATED-MB81");
    await render(
      <MibanOperationsPanel mode="supplier" supplierId={8} ready actorId={11} />
    );
    expect(container.textContent).toContain("作用域不一致");
    expect(container.textContent).not.toContain("U-ISOLATED-MB81");
    expect(container.textContent).not.toContain("隔离夹具待发货");
  });
  it("settlement detail mutation permission rejection clears the whole list and money", async () => {
    fake.review.mockRejectedValue(new Error("无此账本或规则的当前权限"));
    await render(<MibanSettlementPanel mode="platform" ready actorId={11} />);
    await click("读取详情 / 合同快照");
    await type("账本 19 证据引用", "fixture-revoked");
    await type("账本 19 核验说明", "隔离撤权");
    await click("确认可靠快照");
    expect(container.textContent).toContain("整个面板已清屏");
    expect(container.textContent).not.toContain("U-ISOLATED-MB81");
    expect(container.textContent).not.toContain("9007199254740993");
  });
  it("settlement detail permission query error clears the whole list", async () => {
    fake.detail.error = new Error("无此账本或规则的当前权限");
    await render(<MibanSettlementPanel mode="platform" ready actorId={11} />);
    await click("读取详情 / 合同快照");
    expect(container.textContent).toContain("整个面板已清屏");
    expect(container.textContent).not.toContain("U-ISOLATED-MB81");
  });
  it("task detail permission rejection clears the whole task list", async () => {
    fake.take.mockRejectedValue(
      new Error("当前本人无此米伴订单、商家或通知权限")
    );
    await render(<MibanOperationsPanel mode="platform" ready actorId={11} />);
    await click("读取待办详情");
    await type("任务 fixture-task-1 接手说明", "隔离撤权接手");
    await submitForm('textarea[aria-label="任务 fixture-task-1 接手说明"]');
    expect(container.textContent).toContain("已清屏");
    expect(container.textContent).not.toContain("U-ISOLATED-MB81");
    expect(container.textContent).not.toContain("隔离夹具待发货");
  });
});

describe("U settlement payment registration native edge cases", () => {
  it("zero-payable asset is not registered as external money while positive asset remains exact", async () => {
    fake.detail = query(
      settlement({
        assets: [
          {
            assetCode: "BTC",
            received: "1",
            refunded: "1",
            fee: "0",
            payable: "0.000000000000000000",
            referenceCny: null,
            paymentEntryId: "fixture-zero",
            refundEntryId: "fixture-refund",
          },
          {
            assetCode: "USDT",
            received: "1.000000000000000001",
            refunded: "0",
            fee: "0",
            payable: "1.000000000000000001",
            referenceCny: null,
            paymentEntryId: "fixture-positive",
            refundEntryId: null,
          },
        ],
      })
    );
    await render(<MibanSettlementPanel mode="platform" ready actorId={11} />);
    await click("读取详情 / 合同快照");
    await type("账本 19 证据引用", "fixture-payment");
    await type("账本 19 核验说明", "原币零值不登记");
    await type("账本 19 线下付款时间", "2026-11-28T15:00:00+08:00");
    await click("登记线下付款证据（非系统打款）");
    expect(body(fake.register).assets).toEqual([
      { assetCode: "USDT", amount: "1.000000000000000001" },
    ]);
  });
  it("unknown payable cannot be silently omitted or registered; evidence draft is preserved", async () => {
    fake.detail = query(
      settlement({
        assets: [
          {
            assetCode: "BTC",
            received: "1",
            refunded: "0",
            fee: null,
            payable: null,
            referenceCny: null,
            paymentEntryId: "fixture-unknown",
            refundEntryId: null,
          },
        ],
      })
    );
    await render(<MibanSettlementPanel mode="platform" ready actorId={11} />);
    await click("读取详情 / 合同快照");
    await type("账本 19 证据引用", "fixture-unknown");
    await type("账本 19 核验说明", "未知金额不能登记");
    await type("账本 19 线下付款时间", "2026-11-28T15:00:00+08:00");
    await click("登记线下付款证据（非系统打款）");
    expect(fake.register).not.toHaveBeenCalled();
    expect(
      container.querySelector<HTMLInputElement>(
        '[aria-label="账本 19 证据引用"]'
      )!.value
    ).toBe("fixture-unknown");
    expect(container.textContent).not.toContain("外部付款证据已登记");
  });
});

describe("U actual QueryClient auth lifecycle — no network/server/DB", () => {
  it.each(["settlement", "tasks", "inbox"])(
    "%s does not refetch-on-mount loop with host ready=!auth.isFetching",
    async kind => {
      if (kind === "inbox") fake.notifications.data!.items[0].link = { target: "admin_orders", orderId: 81, supplierId: 7, caseId: null };
      const key = [["auth", "me"]] as const;
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: Infinity } },
      });
      const actor = { id: 11, role: "super_admin" };
      client.setQueryData(key, actor, { updatedAt: Date.now() - 60_000 });
      let finish: (value: typeof actor) => void = () => {
        throw new Error("identity refetch not started");
      };
      const fetchIdentity = vi.fn<() => Promise<typeof actor>>(
        () =>
          new Promise(resolve => {
            finish = resolve;
          })
      );
      fake.useIdentityLifecycle = options =>
        useQuery({ queryKey: key, queryFn: fetchIdentity, ...options });
      function Host() {
        const me = useQuery({
          queryKey: key,
          queryFn: fetchIdentity,
          retry: false,
          refetchOnMount: false,
          refetchOnWindowFocus: false,
          staleTime: 15_000,
        });
        const ready = me.isSuccess && !me.isFetching && !me.error;
        if (!ready) return <p>host identity verification guard</p>;
        return kind === "settlement" ? (
          <MibanSettlementPanel
            mode="platform"
            ready={ready}
            actorId={me.data.id}
            readonly
          />
        ) : kind === "tasks" ? (
          <MibanOperationsPanel
            mode="platform"
            ready={ready}
            actorId={me.data.id}
            readonly
          />
        ) : (
          <MibanNotificationInbox
            mode="platform"
            ready={ready}
            actorId={me.data.id}
          />
        );
      }
      await render(
        <QueryClientProvider client={client}>
          <Host />
        </QueryClientProvider>
      );
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 35));
      });
      expect(fetchIdentity).not.toHaveBeenCalled();
      expect(container.textContent).toContain("U-ISOLATED-MB81");
      expect(fake.queries).toHaveBeenCalledWith(
        "auth",
        undefined,
        expect.objectContaining({
          refetchOnMount: false,
          staleTime: 15_000,
          refetchOnWindowFocus: true,
        })
      );
      let refresh: Promise<void> = Promise.resolve();
      await act(async () => {
        refresh = client.refetchQueries({ queryKey: key });
        await new Promise(resolve => setTimeout(resolve, 20));
      });
      expect(fetchIdentity).toHaveBeenCalledTimes(1);
      expect(container.textContent).not.toContain("U-ISOLATED-MB81");
      await act(async () => {
        finish(actor);
        await refresh;
        await new Promise(resolve => setTimeout(resolve, 35));
      });
      expect(fetchIdentity).toHaveBeenCalledTimes(1);
      expect(container.textContent).toContain("U-ISOLATED-MB81");
      await act(async () => {
        client.setQueryData(key, { id: 11, role: "user" });
        await new Promise(resolve => setTimeout(resolve, 20));
      });
      expect(container.textContent).not.toContain("U-ISOLATED-MB81");
      await render(null);
      client.clear();
    }
  );
});
