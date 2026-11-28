import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";
import { prepareMibanPersonalQueries } from "@/lib/miban-wallet-query-scope";
import { d35IdentityKey } from "@shared/miban-architecture-d35-read-state";

/** Initial entry still uses MibanApp's existing barrier. Later account/role changes remount all local drafts. */
export function D35IdentityBoundary({ children }: { children: ReactNode }) {
  const identity = trpc.auth.me.useQuery(undefined, { enabled: false });
  const queryClient = useQueryClient();
  const utils = trpc.useUtils();
  const utilsRef = useRef(utils);
  utilsRef.current = utils;
  const key = d35IdentityKey(identity.data);
  const [accepted, setAccepted] = useState(key);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [retry, setRetry] = useState(0);
  const initialized = useRef(identity.data !== undefined);
  useLayoutEffect(() => {
    if (!initialized.current) {
      if (identity.data === undefined) return;
      // The first identity response belongs to the existing entry barrier.
      initialized.current = true;
      setAccepted(key);
      return;
    }
    if (key === accepted) return;
    let active = true;
    setFailed(false);
    void prepareMibanPersonalQueries(queryClient, () => utilsRef.current.auth.me.fetch(undefined, { staleTime: 0, retry: false }))
      .then(() => { if (active) { setAccepted(d35IdentityKey(utilsRef.current.auth.me.getData())); setGeneration(value => value + 1); } })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [key, accepted, retry, queryClient]);
  if (initialized.current && key !== accepted) return <div role={failed ? "alert" : "status"} aria-live="polite" className="min-h-screen bg-[#F8F6F3] px-6 py-16 text-center text-sm text-gray-600">
    <p>{failed ? "当前身份核验失败，旧页面已清除，请重试。" : "身份或角色已变化，正在重新核验…"}</p>
    {failed && <button type="button" className="mt-3 min-h-10 rounded-lg border px-4" onClick={() => setRetry(value => value + 1)}>重新核验身份</button>}
  </div>;
  return <div key={generation}>{children}</div>;
}
