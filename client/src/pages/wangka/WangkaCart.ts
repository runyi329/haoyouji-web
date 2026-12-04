import { useCallback, useEffect, useState } from "react";

export type WangkaCartItem = {
  productKey: string;
  skuId: string;
  qty: number;
};

const STORAGE_KEY = "wangka_cart_v1";
const CHANGE_EVENT = "wangka-cart-changed";

function readCart(): WangkaCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const value = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .filter((item) => item && typeof item.productKey === "string" && typeof item.skuId === "string")
      .map((item) => ({
        productKey: String(item.productKey),
        skuId: String(item.skuId),
        qty: Math.max(1, Math.min(99, Number(item.qty) || 1)),
      }))
      .slice(0, 30);
  } catch {
    return [];
  }
}

function writeCart(items: WangkaCartItem[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useWangkaCart() {
  const [items, setItems] = useState<WangkaCartItem[]>(() => readCart());

  useEffect(() => {
    const sync = () => setItems(readCart());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const add = useCallback((productKey: string, skuId: string, qty: number) => {
    const current = readCart();
    const index = current.findIndex((item) => item.productKey === productKey && item.skuId === skuId);
    if (index >= 0) {
      current[index] = { ...current[index], qty: Math.min(99, current[index].qty + qty) };
    } else {
      current.push({ productKey, skuId, qty: Math.max(1, Math.min(99, qty)) });
    }
    writeCart(current);
  }, []);

  const update = useCallback((productKey: string, skuId: string, qty: number) => {
    const current = readCart()
      .map((item) =>
        item.productKey === productKey && item.skuId === skuId ? { ...item, qty: Math.max(0, Math.min(99, qty)) } : item
      )
      .filter((item) => item.qty > 0);
    writeCart(current);
  }, []);

  const remove = useCallback((productKey: string, skuId: string) => {
    writeCart(readCart().filter((item) => !(item.productKey === productKey && item.skuId === skuId)));
  }, []);

  const clear = useCallback(() => {
    writeCart([]);
  }, []);

  return {
    items,
    count: items.reduce((sum, item) => sum + item.qty, 0),
    add,
    update,
    remove,
    clear,
  };
}
