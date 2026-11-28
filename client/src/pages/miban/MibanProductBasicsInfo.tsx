import type { LimitedProduct } from "@shared/miban-limited-products";
import MibanSellerInfo from "./MibanSellerInfo";
import {
  assertMibanProductShipping,
  DEFAULT_MIBAN_PRODUCT_SHIPPING,
  formatMibanProductShipping,
  getMibanProductBasicInformation,
  MIBAN_SHIPPING_COLLECT_ACKNOWLEDGEMENT,
  PRODUCT_BASIC_INFORMATION_KEYS,
  PRODUCT_BASIC_INFORMATION_LABELS,
  type MibanProductShippingAddress,
} from "@shared/miban-product-basics";

/** Catch shared validation in a pure adapter, never throw from a component's render. */
export function getMibanProductShippingError(product: LimitedProduct | undefined, address: MibanProductShippingAddress, acknowledged: boolean): string | null {
  if (!product) return "商品资料暂不可用";
  try {
    assertMibanProductShipping(product, address, acknowledged);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "配送范围资料无效，请刷新商品资料";
  }
}

export function productShippingText(product: LimitedProduct): string {
  return product.productBasics?.shippingText ?? formatMibanProductShipping(product.productBasics?.shipping ?? DEFAULT_MIBAN_PRODUCT_SHIPPING, product);
}

export function MibanProductBasicsInfo({ product, className = "", labelClassName = "font-semibold", rowClassName = "", omitKeys = [] }: {
  product: LimitedProduct;
  className?: string;
  labelClassName?: string;
  rowClassName?: string;
  omitKeys?: readonly string[];
}) {
  const information = getMibanProductBasicInformation(product);
  return <div className={className} data-testid="product-basics-info">
    {PRODUCT_BASIC_INFORMATION_KEYS.filter(key => information[key] && !omitKeys.includes(key)).map(key => <p key={key} className={rowClassName}>
      <span className={labelClassName}>{PRODUCT_BASIC_INFORMATION_LABELS[key]}：</span>{information[key]}
    </p>)}
    <p className={rowClassName}><span className={labelClassName}>配送说明：</span>{productShippingText(product)}</p>
    <MibanSellerInfo productKey={product.key} className={rowClassName} />
  </div>;
}

/** A cart with several collect products has exactly one explicit acknowledgement. */
export function MibanProductShippingConfirmation({ products, acknowledged, onAcknowledgedChange, disabled = false, className = "", accent = "#0D7A3E", error }: {
  products: LimitedProduct[];
  acknowledged: boolean;
  onAcknowledgedChange?: (value: boolean) => void;
  disabled?: boolean;
  className?: string;
  accent?: string;
  error?: string | null;
}) {
  const unique = Array.from(new Map(products.map(product => [product.key, product])).values());
  const collect = unique.some(product => product.productBasics?.shipping.mode === "collect");
  return <section className={className} aria-label="配送说明" data-testid="shipping-policy-confirmation">
    {unique.map(product => <p key={product.key} className="text-[12px] leading-6"><span className="font-semibold">{unique.length > 1 ? `${product.detail.title} · ` : ""}配送说明：</span>{productShippingText(product)}</p>)}
    {unique.map(product => <MibanSellerInfo key={`seller-${product.key}`} productKey={product.key} />)}
    {collect && (onAcknowledgedChange ? <label className="mt-2 flex items-start gap-2 text-[12px] leading-6" style={{ color: accent }}>
      <input type="checkbox" checked={acknowledged} disabled={disabled} onChange={event => onAcknowledgedChange(event.target.checked)} className="mt-1.5 h-4 w-4 shrink-0" style={{ accentColor: accent }} />
      <span>{MIBAN_SHIPPING_COLLECT_ACKNOWLEDGEMENT}</span>
    </label> : <p className="mt-2 text-[12px] leading-6" style={{ color: accent }}>{acknowledged ? MIBAN_SHIPPING_COLLECT_ACKNOWLEDGEMENT : "请返回确认订单勾选已知晓运费到付"}</p>)}
    {error && <p role="alert" className="mt-2 text-[11px] leading-5 text-red-500">{error}</p>}
  </section>;
}
