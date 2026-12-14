export type AmwayCartItem = {
  skuCode: string;
  skuId: string;
  qty: number;
};

const KEY = "amway-cart-v1";

export function readAmwayCart(): AmwayCartItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row) => ({
        skuCode: String(row?.skuCode || ""),
        skuId: String(row?.skuId || ""),
        qty: Math.max(1, Math.min(99, Number(row?.qty) || 1)),
      }))
      .filter((row) => row.skuCode && row.skuId);
  } catch {
    return [];
  }
}

export function writeAmwayCart(items: AmwayCartItem[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // localStorage 不可用时不影响页面浏览。
  }
  window.dispatchEvent(new CustomEvent("amway-cart-change"));
}

export function addAmwayCartItem(item: AmwayCartItem): AmwayCartItem[] {
  const items = readAmwayCart();
  const index = items.findIndex((row) => row.skuCode === item.skuCode && row.skuId === item.skuId);
  if (index >= 0) {
    items[index] = { ...items[index], qty: Math.min(99, items[index].qty + item.qty) };
  } else {
    items.push(item);
  }
  writeAmwayCart(items);
  return items;
}

export function updateAmwayCartItem(skuCode: string, skuId: string, qty: number): AmwayCartItem[] {
  const items = readAmwayCart();
  const next = items
    .map((row) => (row.skuCode === skuCode && row.skuId === skuId ? { ...row, qty: Math.max(0, Math.min(99, qty)) } : row))
    .filter((row) => row.qty > 0);
  writeAmwayCart(next);
  return next;
}

export function removeAmwayCartItem(skuCode: string, skuId: string): AmwayCartItem[] {
  return updateAmwayCartItem(skuCode, skuId, 0);
}

export function clearAmwayCart(): void {
  writeAmwayCart([]);
}

export function amwayCartCount(): number {
  return readAmwayCart().reduce((sum, row) => sum + row.qty, 0);
}
