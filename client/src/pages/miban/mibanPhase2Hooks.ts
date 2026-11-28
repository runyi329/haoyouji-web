import { useEffect, useRef } from "react";
import { createPhase2CommandGate } from "./mibanPhase2State";

/** Each keyed scope owns its own synchronous command gate and late-result lifetime. */
export function usePhase2CommandLifetime() {
  const gate = useRef(createPhase2CommandGate());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    gate.current = createPhase2CommandGate();
    return () => {
      alive.current = false;
      gate.current.dispose();
    };
  }, []);
  return { gate, alive };
}

export function phase2IsAuthorizationFailure(reason: unknown): boolean {
  if (typeof reason === "object" && reason !== null && "data" in reason) {
    const data = reason.data;
    if (
      typeof data === "object" &&
      data !== null &&
      "code" in data &&
      (data.code === "FORBIDDEN" || data.code === "UNAUTHORIZED")
    )
      return true;
  }
  return (
    reason instanceof Error &&
    /撤权|撤销|授权失效|无权|未授权|无此.*权限|FORBIDDEN|UNAUTHORIZED/.test(
      reason.message
    )
  );
}

export function usePhase2AuthorizationFailure(
  reason: unknown,
  onRevoked: () => void
) {
  useEffect(() => {
    if (phase2IsAuthorizationFailure(reason)) onRevoked();
  }, [reason, onRevoked]);
}
