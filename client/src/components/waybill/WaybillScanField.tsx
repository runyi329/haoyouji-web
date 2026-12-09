import { useId, useRef, useState } from "react";
import { ScanLine, X } from "lucide-react";
import { toast } from "sonner";
import { CameraScanner } from "@/components/scanner/CameraScanner";
import { detectWaybillCourier, normalizeWaybill, type WaybillCourier } from "./waybill-courier";

export type WaybillTheme = {
  primary?: string;
  primarySoft?: string;
  text?: string;
  muted?: string;
  subtle?: string;
  line?: string;
  success?: string;
};

const DEFAULT_THEME: Required<WaybillTheme> = {
  primary: "#2563EB",
  primarySoft: "#EFF6FF",
  text: "#111827",
  muted: "#6B7280",
  subtle: "#9CA3AF",
  line: "#E5E7EB",
  success: "#059669",
};

export type WaybillScanFieldProps = {
  /** 当前运单号 */
  trackingNo: string;
  onTrackingNoChange: (value: string) => void;
  /** 当前快递公司（可空） */
  company: string;
  onCompanyChange: (value: string) => void;
  /** 下拉可选项；公司为文本模式时用于 datalist 建议 */
  couriers?: WaybillCourier[];
  /** select：固定下拉；text：可自由输入 + 建议 */
  companyMode?: "select" | "text";
  /** 不同商城的快递公司命名差异，例如米伴把 EMS 叫 “EMS” */
  companyNameMap?: Partial<Record<string, string>>;
  disabled?: boolean;
  placeholder?: string;
  companyPlaceholder?: string;
  companyAriaLabel?: string;
  inputClassName?: string;
  inputStyle?: React.CSSProperties;
  companyInputClassName?: string;
  companyInputStyle?: React.CSSProperties;
  helperClassName?: string;
  scanButtonClassName?: string;
  theme?: WaybillTheme;
  scanTitle?: string;
  scanDescription?: string;
  brandTitle?: string;
  brandSubtitle?: string;
  brandLogo?: string;
  /** 是否展示扫码按钮，默认展示 */
  showScanButton?: boolean;
  /** 是否允许“无需物流，直接发货” */
  allowNoLogistics?: boolean;
  noLogistics?: boolean;
  onNoLogisticsChange?: (value: boolean) => void;
  onScanned?: (code: string, courier: WaybillCourier | null) => void;
};

/**
 * 商城发货通用组件：运单号输入 + 快递单扫码 + 快递公司自动识别。
 *
 * 扫码后自动填入运单号并按前缀识别快递公司（SF/JD/JT/YT/ZTO/STO/YD/DP/EMS）；
 * 纯数字单号无法可靠区分快递公司，识别不到时保留管理员已选公司，由管理员手动确认。
 */
export function WaybillScanField({
  trackingNo,
  onTrackingNoChange,
  company,
  onCompanyChange,
  couriers = [],
  companyMode = "select",
  companyNameMap,
  disabled = false,
  placeholder = "物流单号（可扫码）",
  companyPlaceholder = "快递公司（可手动输入或选择）",
  companyAriaLabel = "快递公司",
  inputClassName,
  inputStyle,
  companyInputClassName,
  companyInputStyle,
  helperClassName,
  scanButtonClassName,
  theme,
  scanTitle = "扫描快递单",
  scanDescription = "对准快递单上的条形码，自动填写单号并识别快递公司",
  brandTitle = "商城发货扫描",
  brandSubtitle = "将快递单条形码放入取景框",
  brandLogo,
  showScanButton = true,
  allowNoLogistics = false,
  noLogistics = false,
  onNoLogisticsChange,
  onScanned,
}: WaybillScanFieldProps) {
  const colors = { ...DEFAULT_THEME, ...theme };
  const [scanOpen, setScanOpen] = useState(false);
  const scanHandledRef = useRef(false);
  const listId = useId();

  const resolveCompanyName = (courier: WaybillCourier) =>
    companyNameMap?.[courier.code] || courier.name;

  const handleDetected = (raw: string) => {
    if (scanHandledRef.current) return;
    const code = normalizeWaybill(raw);
    if (!code) {
      toast.error("没有识别到有效快递单号，请对准快递单条形码重试");
      return;
    }
    scanHandledRef.current = true;
    onTrackingNoChange(code);
    const courier = detectWaybillCourier(code);
    if (courier) onCompanyChange(resolveCompanyName(courier));
    setScanOpen(false);
    if (courier) toast.success(`已识别 ${resolveCompanyName(courier)} 单号`);
    else toast.success("已读取快递单号，请确认或选择快递公司");
    onScanned?.(code, courier);
  };

  const helperText = company
    ? `快递公司：${company}`
    : trackingNo
      ? "未识别快递公司，请手动选择或填写"
      : "扫描快递单条形码，自动填写单号";

  const defaultInputClass =
    "w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-xs outline-none";
  const defaultCompanyInputClass =
    "w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-[11px] outline-none";

  return (
    <div className="min-w-0">
      {allowNoLogistics ? (
        <p
          className="mb-2 rounded-lg px-2.5 py-1.5 text-[10px] leading-4"
          style={{ background: colors.primarySoft, color: colors.muted }}
        >
          两种发货方式：填写快递单号走物流发货，或勾选“无需物流”直接发货。发货后 15 天自动确认收货。
        </p>
      ) : null}
      {allowNoLogistics ? (
        <label
          className="mb-2 flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2"
          style={{ borderColor: colors.line, background: noLogistics ? colors.primarySoft : "#FFFFFF" }}
        >
          <input
            type="checkbox"
            checked={noLogistics}
            onChange={(event) => onNoLogisticsChange?.(event.target.checked)}
            disabled={disabled}
            className="mt-0.5 h-4 w-4 shrink-0 accent-current"
            style={{ color: colors.primary }}
            aria-label="无需物流，直接发货"
          />
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold" style={{ color: colors.text }}>
              无需物流，直接发货
            </span>
            <span className="mt-0.5 block text-[10px] leading-4" style={{ color: colors.muted }}>
              到店自提、虚拟商品或当面交付可勾选；勾选后不用填写快递单号与快递公司。
            </span>
          </span>
        </label>
      ) : null}
      {noLogistics ? (
        <div
          className="rounded-xl border border-dashed px-3 py-2.5 text-[11px] leading-5"
          style={{ borderColor: colors.line, background: colors.primarySoft, color: colors.text }}
        >
          已选择无需物流：本次不填写快递单号，确认后订单直接标记为已发货。
        </div>
      ) : (
      <>
      <div className="relative min-w-0">
        <input
          style={{ ...inputStyle, paddingRight: showScanButton ? 46 : undefined }}
          className={inputClassName || defaultInputClass}
          value={trackingNo}
          onChange={(event) => {
            onTrackingNoChange(event.target.value);
            const detected = detectWaybillCourier(event.target.value);
            if (detected) onCompanyChange(resolveCompanyName(detected));
          }}
          placeholder={placeholder}
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          aria-label="物流单号"
        />
        {showScanButton ? (
          <button
            type="button"
            onClick={() => {
              scanHandledRef.current = false;
              setScanOpen(true);
            }}
            disabled={disabled}
            className={
              scanButtonClassName ||
              "absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full disabled:opacity-40"
            }
            style={
              scanButtonClassName
                ? undefined
                : { background: colors.primarySoft, color: colors.primary }
            }
            aria-label="扫描快递单条形码"
            title="扫描快递单"
          >
            <ScanLine size={16} />
          </button>
        ) : null}
      </div>

      {companyMode === "select" ? (
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span
            className={helperClassName || "min-w-0 flex-1 truncate text-[10px]"}
            style={{ color: company ? colors.success : colors.subtle }}
          >
            {helperText}
          </span>
          <select
            value={company}
            onChange={(event) => onCompanyChange(event.target.value)}
            disabled={disabled}
            className="h-8 max-w-[136px] shrink-0 rounded-full border bg-white px-2.5 text-[10px] font-semibold outline-none disabled:opacity-50"
            style={{ borderColor: colors.line, color: colors.text }}
            aria-label={companyAriaLabel}
          >
            <option value="">{companyPlaceholder}</option>
            {couriers.map((courier) => (
              <option key={courier.code} value={courier.name}>
                {courier.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="mt-1.5 min-w-0 space-y-1.5">
          <div
            className={helperClassName || "truncate text-[10px]"}
            style={{ color: company ? colors.success : colors.subtle }}
          >
            {helperText}
          </div>
          <input
            list={listId}
            value={company}
            onChange={(event) => onCompanyChange(event.target.value)}
            placeholder={companyPlaceholder}
            disabled={disabled}
            style={companyInputStyle}
            className={companyInputClassName || defaultCompanyInputClass}
            aria-label={companyAriaLabel}
          />
          <datalist id={listId}>
            {couriers.map((courier) => (
              <option key={courier.code} value={courier.name} />
            ))}
          </datalist>
        </div>
      )}
      </>
      )}

      {scanOpen ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60"
          onClick={(event) => {
            event.stopPropagation();
            setScanOpen(false);
          }}
        >
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[15px] font-bold" style={{ color: colors.text }}>
                  {scanTitle}
                </div>
                <div className="mt-0.5 text-[10px] leading-4" style={{ color: colors.muted }}>
                  {scanDescription}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScanOpen(false)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
                style={{ background: colors.primarySoft }}
                aria-label="关闭扫码"
              >
                <X size={16} style={{ color: colors.muted }} />
              </button>
            </div>
            <CameraScanner
              active={scanOpen}
              onDetected={handleDetected}
              onStop={() => setScanOpen(false)}
              startLabel="打开相机扫描快递单"
              brandLogo={brandLogo}
              brandTitle={brandTitle}
              brandSubtitle={brandSubtitle}
            />
            <p className="mt-2 text-center text-[9px] leading-4" style={{ color: colors.subtle }}>
              支持 Code 128、Code 39、EAN-13 等常见快递单条码；识别后仍可手动修改单号与快递公司。
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
