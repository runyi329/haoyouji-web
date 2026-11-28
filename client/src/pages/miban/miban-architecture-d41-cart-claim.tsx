import { useEffect, useRef } from "react";
import { mtrpc } from "./mibanTrpc";

/** No localStorage session identifier or cookie access. The server binds only its signed cookie. */
export function D41CartClaim({ userId, onClaimed }: { userId: string | null; onClaimed: () => void }) {
  const attempted = useRef<string | null>(null);
  const callback = useRef(onClaimed);
  callback.current = onClaimed;
  const claim = mtrpc.cart.claimAnonymous.useMutation({ onSuccess: () => callback.current() });
  useEffect(() => {
    if (!userId) { attempted.current = null; return; }
    if (attempted.current === userId) return;
    attempted.current = userId;
    claim.mutate();
  }, [userId]);
  if (!claim.error) return null;
  return <p role="status" className="px-3 py-2 text-xs leading-5 text-amber-800">匿名购物车未迁移：请确认使用原匿名会话并登录本人账户。当前账户购物车仍可单独使用。</p>;
}
