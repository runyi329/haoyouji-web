import { describe, expect, it, vi } from "vitest";
import {
  createPhase2CommandGate,
  phase2DecimalText,
  phase2FailureText,
  phase2IdentityAllowed,
  phase2ScopeKey,
  phase2ScopeReady,
  type MibanPhase2Scope,
} from "./mibanPhase2State";
import { isMibanPersonalQuery } from "../../lib/miban-wallet-query-scope";
const scope: MibanPhase2Scope = {
  mode: "supplier",
  ready: true,
  actorId: 11,
  supplierId: 7,
};

describe("U phase2 state — dependency-injected, no server/DB/network", () => {
  it("existing startsWith miban cache predicate covers settlement and operations but not public seller DTO", () => {
    for (const route of [
      ["mibanSettlement", "myList"],
      ["mibanSettlement", "adminDetail"],
      ["mibanOperations", "notifications"],
      ["mibanOperations", "myTasks"],
      ["mibanOperations", "adminTasks"],
    ]) {
      expect(
        isMibanPersonalQuery({
          queryKey: [route, { input: { supplierId: 7 } }],
        })
      ).toBe(true);
    }
    expect(
      isMibanPersonalQuery({
        queryKey: [
          ["mibanMerchant", "productSeller"],
          { input: { productKey: "public" } },
        ],
      })
    ).toBe(false);
    expect(
      isMibanPersonalQuery({ queryKey: ["mibanOperations", "notifications"] })
    ).toBe(false);
    expect(isMibanPersonalQuery({ queryKey: [["public", "catalog"]] })).toBe(
      false
    );
  });
  it.each([null, 0, -1, 1.5, Number.NaN])(
    "invalid actor %s fails closed",
    actorId => {
      expect(phase2ScopeReady({ ...scope, actorId })).toBe(false);
    }
  );
  it("ready/supplier and current actor guards reject stale identity or revoked platform role", () => {
    const identity = {
      isSuccess: true,
      isFetching: false,
      data: { id: 11, role: "user" },
    };
    expect(phase2IdentityAllowed(scope, identity)).toBe(true);
    expect(phase2IdentityAllowed({ ...scope, ready: false }, identity)).toBe(
      false
    );
    expect(phase2ScopeReady({ ...scope, supplierId: undefined })).toBe(false);
    expect(
      phase2IdentityAllowed(scope, { ...identity, data: { id: 12 } })
    ).toBe(false);
    expect(
      phase2IdentityAllowed(scope, { ...identity, isFetching: true })
    ).toBe(false);
    expect(
      phase2IdentityAllowed(scope, { ...identity, error: new Error("已撤权") })
    ).toBe(false);
    expect(
      phase2IdentityAllowed({ ...scope, mode: "platform" }, identity)
    ).toBe(false);
    expect(
      phase2IdentityAllowed(
        { ...scope, mode: "platform" },
        { ...identity, data: { id: 11, role: "super_admin" } }
      )
    ).toBe(true);
    expect(phase2ScopeKey(scope)).not.toBe(
      phase2ScopeKey({ ...scope, actorId: 12 })
    );
    expect(phase2ScopeKey(scope)).not.toBe(
      phase2ScopeKey({ ...scope, supplierId: 8 })
    );
  });
  it("original currency remains an exact 18-digit string with no sum or CNY conversion", () => {
    expect(phase2DecimalText("9007199254740993.123456789012345678")).toBe(
      "9007199254740993.123456789012345678"
    );
    expect(phase2DecimalText("0.000000000000000001")).toBe(
      "0.000000000000000001"
    );
    expect(phase2DecimalText("1.230000000000000000")).toBe("1.23");
    expect(phase2DecimalText(null)).toBe("待核对");
    expect(phase2DecimalText("NaN")).toBe("待核对");
    expect(phase2DecimalText("1e18")).toBe("待核对");
  });
  it("conflict demands a refresh and keeps the draft, never claims success", () => {
    expect(phase2FailureText(new Error("版本冲突"))).toContain("请先刷新");
    expect(phase2FailureText({ data: { code: "CONFLICT" } })).toContain(
      "草稿仍保留"
    );
  });
  it("same-body failed retry retains UUID; success/new-body gets a new UUID", async () => {
    const uuid = vi
      .fn()
      .mockReturnValueOnce("uuid-a")
      .mockReturnValueOnce("uuid-b");
    const gate = createPhase2CommandGate(uuid);
    const execute = vi
      .fn<(id: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error("网络失败"))
      .mockResolvedValue("ok");
    await expect(gate.run("body-a", execute)).rejects.toThrow("网络失败");
    await expect(gate.run("body-a", execute)).resolves.toEqual({
      skipped: false,
      value: "ok",
    });
    expect(execute.mock.calls.map(call => call[0])).toEqual([
      "uuid-a",
      "uuid-a",
    ]);
    await gate.run("body-b", execute);
    expect(execute.mock.calls[2][0]).toBe("uuid-b");
  });
  it("double submit synchronously gates before React updates", async () => {
    let finish: (value: string) => void = () => {
      throw new Error("promise not created");
    };
    const gate = createPhase2CommandGate(() => "uuid-a");
    const execute = vi.fn(
      () =>
        new Promise<string>(resolve => {
          finish = resolve;
        })
    );
    const first = gate.run("body", execute);
    expect(gate.pending).toBe(true);
    expect(await gate.run("body", execute)).toEqual({ skipped: true });
    expect(execute).toHaveBeenCalledTimes(1);
    finish("ok");
    await first;
    expect(gate.pending).toBe(false);
  });
  it("disposed identity cannot apply a late result or reuse the old command gate", async () => {
    let finish: (value: string) => void = () => {
      throw new Error("promise not created");
    };
    const gate = createPhase2CommandGate(() => "uuid-a");
    const first = gate.run(
      "old-actor",
      () =>
        new Promise<string>(resolve => {
          finish = resolve;
        })
    );
    gate.dispose();
    finish("old-private-result");
    expect(await first).toEqual({ skipped: true });
    const execute = vi.fn().mockResolvedValue("unexpected");
    expect(await gate.run("new-actor", execute)).toEqual({ skipped: true });
    expect(execute).not.toHaveBeenCalled();
  });
});
