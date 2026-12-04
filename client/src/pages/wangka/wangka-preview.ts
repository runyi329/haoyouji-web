import { useCallback, useEffect, useState } from "react";

const KEY = "wangka_preview_user_v1";
const EVENT = "wangka-preview-changed";

export function isWangkaPreviewMode(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(KEY) === "1";
}

export function useWangkaPreviewMode() {
  const [preview, setPreview] = useState<boolean>(() => isWangkaPreviewMode());

  useEffect(() => {
    const sync = () => setPreview(isWangkaPreviewMode());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setMode = useCallback((value: boolean) => {
    if (value) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
    setPreview(value);
  }, []);

  return { preview, setPreview: setMode };
}
