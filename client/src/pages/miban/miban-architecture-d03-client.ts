export type D03ClientKind = "single" | "cart" | "annual";
export type D03Attempt = { requestId: string; kind: D03ClientKind; intent: string; phase: "draft" | "submitted" | "unconfirmed" | "rolled_back" | "confirmed"; payload?: Record<string, unknown>; receipt?: any; retryToken?: string };
type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
export function d03ClientCanonical(v: unknown): string {
  return JSON.stringify(v, (_key, value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value).sort()) out[k] = value[k];
    return out;
  });
}
/** One pending slot per owner across ALL three entry points, no global anonymous/default key. */
export function createD03ClientStore(storage: Storage, owner: string, uuid: () => string) {
  if (!/^[1-9]\d*$/.test(owner)) throw new Error("请先登录本人账户");
  const key = `miban-d03-payment:${owner}`;
  const read = (): D03Attempt | null => {
    const text = storage.getItem(key);
    if (!text) return null;
    const a = JSON.parse(text);
    if (!/^[0-9a-f-]{36}$/i.test(a?.requestId) || !["single", "cart", "annual"].includes(a.kind) || !["draft", "submitted", "unconfirmed", "rolled_back", "confirmed"].includes(a.phase) || typeof a.intent !== "string") throw new Error("原付款恢复记录损坏，须平台核对，不能新建付款");
    return a;
  };
  const write = (a: D03Attempt) => { storage.setItem(key, JSON.stringify(a)); return a; };
  return {
    read,
    /** 只在服务端确认没有准入/请求记录后调用；不重试、不退款、不改动任何业务数据。 */
    discard(): void { storage.removeItem(key); },
    reserve(kind: D03ClientKind): D03Attempt {
      const a = read();
      if (a && a.phase !== "confirmed") return a;
      return write({ requestId: uuid(), kind, intent: "", phase: "draft" });
    },
    /** Called BEFORE benefits.refreshForConfirmation / preparePayment. No ID churn during quotes. */
    draft(kind: D03ClientKind, intent: unknown): D03Attempt {
      const before = read(), canonical = d03ClientCanonical(intent);
      if (before && ["submitted", "unconfirmed", "rolled_back"].includes(before.phase)) throw new Error("原付款尚待恢复，请按原请求号查询或同号重做，不能改变输入再次付款");
      if (before?.phase === "draft" && before.intent === "") return write({ ...before, kind, intent: canonical });
      if (before?.phase === "draft" && before.kind === kind && before.intent === canonical) return before;
      return write({ requestId: uuid(), kind, intent: canonical, phase: "draft" });
    },
    submit(requestId: string, payload: Record<string, unknown>): D03Attempt {
      const a = read();
      if (!a || a.requestId !== requestId || a.phase !== "draft") throw new Error("原付款请求已变动，禁止陈旧提交");
      return write({ ...a, phase: "submitted", payload: JSON.parse(JSON.stringify({ ...payload, requestId })) });
    },
    failed(message: string): D03Attempt {
      const a = read();
      if (!a || !["submitted", "unconfirmed"].includes(a.phase)) throw new Error("未找到原付款提交");
      const proof = /^D03_ROLLED_BACK:([A-Za-z0-9_-]+\.[a-f0-9]{64})$/.exec(message);
      return write({ ...a, phase: proof ? "rolled_back" : "unconfirmed", retryToken: proof?.[1] });
    },
    restore(result: { requestId: string; status: "confirmed" | "unconfirmed"; receipt?: any }): D03Attempt {
      const a = read();
      if (!a || a.requestId !== result.requestId) throw new Error("查询结果与原请求不符");
      if (result.status === "confirmed") {
        if (result.receipt?.requestId !== a.requestId) throw new Error("原回执不完整");
        return write({ ...a, phase: "confirmed", receipt: result.receipt });
      }
      // Missing SQL record can NEVER grant retry or silently discard a valid rollback proof.
      return a.phase === "rolled_back" ? a : write({ ...a, phase: "unconfirmed" });
    },
    retry(): Record<string, unknown> {
      const a = read();
      if (!a || a.phase !== "rolled_back" || !a.retryToken || !a.payload) throw new Error("只允许确定回滚后原号原参数重做");
      write({ ...a, phase: "submitted" });
      return { ...a.payload, requestId: a.requestId, d03RetryToken: a.retryToken };
    },
    confirmed(receipt: any): D03Attempt {
      const a = read();
      if (!a || !a.payload || receipt?.requestId !== a.requestId) throw new Error("完整原请求回执待核对，不能清除恢复记录");
      return write({ ...a, phase: "confirmed", receipt });
    },
  };
}
