import type { TagMarginStockSaleEdit } from "@/components/TagMarginStockSaleEditor";
import type { TagMarginRecord } from "@shared/tag-margin-assets";

export const CRYPTO_COINS = ["BTC", "ETH", "SOL", "LDO", "USDT", "元"];

export type RightMarginEdit = {
  assetType: 'currency' | 'stock';
  coin: string;
  amount: string;
  label: string;
  date: string;
  symbol: string;
  code: string;
  name: string;
  quantity: string;
  referencePrice: string;
  priceDate: string;
  priceUpdatedAt: string;
  purchasePrice: string;
  sales: TagMarginStockSaleEdit[];
};

export const emptyCurrencyMargin = (date = new Date().toISOString().slice(0, 10)): RightMarginEdit => ({
  assetType: 'currency', coin: 'ETH', amount: '', label: '', date,
  symbol: '', code: '', name: '', quantity: '', referencePrice: '', priceDate: '', priceUpdatedAt: '', purchasePrice: '', sales: [],
});

export const emptyStockMargin = (date = new Date().toISOString().slice(0, 10)): RightMarginEdit => ({
  assetType: 'stock', coin: '', amount: '', label: '', date,
  symbol: '', code: '', name: '', quantity: '', referencePrice: '', priceDate: '', priceUpdatedAt: '', purchasePrice: '', sales: [],
});

export function toRightMarginEdit(record: TagMarginRecord, date: string): RightMarginEdit {
  if (record.assetType === 'stock') {
    return {
      assetType: 'stock', coin: '', amount: '', label: record.label, date: record.date || date,
      symbol: record.symbol, code: record.code, name: record.name, quantity: String(record.quantity),
      referencePrice: record.referencePrice > 0 ? String(record.referencePrice) : '',
      priceDate: record.priceDate, priceUpdatedAt: record.priceUpdatedAt,
      purchasePrice: record.purchasePrice !== undefined ? String(record.purchasePrice) : '',
      sales: Array.isArray(record.sales)
        ? record.sales.map((sale) => ({ quantity: String(sale?.quantity ?? ''), price: String(sale?.price ?? ''),
          ...(sale && Object.prototype.hasOwnProperty.call(sale, 'feeRate') ? { feeRate: sale.feeRate } : {}),
          ...(sale && Object.prototype.hasOwnProperty.call(sale, 'date') ? { date: String(sale.date ?? '') } : {}) }))
        : Object.prototype.hasOwnProperty.call(record, 'sales') ? [{ quantity: '', price: '' }] : [],
    };
  }
  return {
    assetType: 'currency', coin: record.coin || '元', amount: String(record.amount), label: record.label, date: record.date || date,
    symbol: '', code: '', name: '', quantity: '', referencePrice: '', priceDate: '', priceUpdatedAt: '', purchasePrice: '', sales: [],
  };
}
