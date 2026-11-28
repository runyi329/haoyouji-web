export type MibanPhase2Scope = {
  mode: "platform" | "supplier" | "self";
  ready: boolean;
  actorId: number | null;
  supplierId?: number;
};

export const phase2CardClass =
  "min-w-0 rounded-2xl border border-gray-100 bg-white p-4";
export const phase2InputClass =
  "mt-1 w-full min-h-11 min-w-0 max-w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[16px] outline-none focus:border-orange-400 disabled:opacity-50";
export const phase2ButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-orange-200 px-3 py-2 text-xs font-semibold text-orange-700 disabled:cursor-not-allowed disabled:opacity-50";

export function phase2ScopeReady(scope: MibanPhase2Scope): boolean {
  return (
    scope.ready &&
    Number.isSafeInteger(scope.actorId) &&
    (scope.actorId ?? 0) > 0 &&
    (scope.mode !== "supplier" ||
      (Number.isSafeInteger(scope.supplierId) && (scope.supplierId ?? 0) > 0))
  );
}

export function phase2ScopeKey(scope: MibanPhase2Scope): string {
  return `${scope.mode}:${scope.actorId ?? "none"}:${scope.supplierId ?? "none"}`;
}

export function phase2IdentityAllowed(
  scope: MibanPhase2Scope,
  identity: {
    isSuccess: boolean;
    isFetching: boolean;
    error?: unknown;
    data?: { id: number; role?: string } | null;
  }
): boolean {
  return (
    phase2ScopeReady(scope) &&
    identity.isSuccess &&
    !identity.isFetching &&
    !identity.error &&
    identity.data?.id === scope.actorId &&
    (scope.mode !== "platform" || identity.data.role === "super_admin")
  );
}

export function phase2FailureText(reason: unknown): string {
  const message =
    reason instanceof Error ? reason.message : "请求失败，请重试。";
  if (phase2IsConflict(reason))
    return `${message} 当前版本已失效，请先刷新核对最新版本；草稿仍保留，不会自动覆盖。`;
  return message;
}

export function phase2IsConflict(reason: unknown): boolean {
  if (
    reason instanceof Error &&
    /版本|冲突|CONFLICT|version|conflict/i.test(reason.message)
  )
    return true;
  if (typeof reason !== "object" || reason === null) return false;
  const data = "data" in reason ? reason.data : undefined;
  return (
    typeof data === "object" &&
    data !== null &&
    "code" in data &&
    data.code === "CONFLICT"
  );
}

/** Display only: never combines assets or uses Number for original-currency amounts. */
export function phase2DecimalText(value: string | null | undefined): string {
  if (
    value === null ||
    value === undefined ||
    !/^-?\d+(\.\d{1,18})?$/.test(value)
  )
    return "待核对";
  const parts = value.split(".");
  const fraction = parts[1]?.replace(/0+$/, "");
  return fraction ? `${parts[0]}.${fraction}` : parts[0];
}

export function phase2DateText(value: string | null | undefined): string {
  return value ? value.replace("T", " ").slice(0, 19) : "未登记";
}

/** Acquires synchronously before the first await; same-body failure retries retain UUID. */
export function createPhase2CommandGate(
  uuid: () => string = () => crypto.randomUUID()
) {
  let pending = false;
  let disposed = false;
  let request: { fingerprint: string; requestId: string } | null = null;
  return {
    get pending() {
      return pending;
    },
    clear() {
      if (!pending) request = null;
    },
    dispose() {
      disposed = true;
      request = null;
    },
    async run<T>(
      fingerprint: string,
      execute: (requestId: string) => Promise<T>
    ): Promise<{ skipped: true } | { skipped: false; value: T }> {
      if (pending || disposed) return { skipped: true };
      pending = true;
      try {
        if (request?.fingerprint !== fingerprint)
          request = { fingerprint, requestId: uuid() };
        const value = await execute(request.requestId);
        if (disposed) return { skipped: true };
        request = null;
        return { skipped: false, value };
      } finally {
        pending = false;
      }
    },
  };
}
