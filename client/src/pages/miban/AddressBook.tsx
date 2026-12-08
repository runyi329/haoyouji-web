// @ts-nocheck
import { getD35ReadState } from "@shared/miban-architecture-d35-read-state";
import { D35ReadStatus } from "@/components/miban-architecture-d35-read-status";
import { useId, useState } from "react";
import { D37LiveStatus } from "@/components/miban-architecture-d37-accessibility";
import { mtrpc } from "./mibanTrpc";
import { toast } from "sonner";
import { MapPin, Plus, Pencil, Trash2, Check, ChevronRight } from "lucide-react";
import { provinces, getCities, getDistricts, withCurrentRegionOption } from "./regionData";
import { normalizeMibanReceiverPhone, getMibanReceiverPhoneError, formatMibanCheckoutError } from "../../../../shared/miban-shipping";

import { validateD36Address } from "../../../../shared/miban-architecture-d36-address";
import { canUseAddressForSelection } from "../../../../shared/miban-address-selection";

const QUICK_LABELS = ["家", "公司", "父母家"];
const LABEL_ICON: Record<string, string | null> = { "家": null, "公司": null, "父母家": null };

interface AddressFormProps {
  initial?: any;
  onSave: (data: any) => void;
  onCancel: () => void;
  saving?: boolean;
}

function AddressForm({ initial, onSave, onCancel, saving }: AddressFormProps) {
  const fieldId = useId();
  const [validationMessage, setValidationMessage] = useState("");
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [saveAttempted, setSaveAttempted] = useState(false);
  const phoneError = getMibanReceiverPhoneError(phone);
  const [province, setProvince] = useState(initial?.province ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [district, setDistrict] = useState(initial?.district ?? "");
  const [detail, setDetail] = useState(initial?.detail ?? "");
  const [label, setLabel] = useState(initial?.label ?? "家");
  const [customLabel, setCustomLabel] = useState(
    initial?.label && !QUICK_LABELS.includes(initial.label) ? initial.label : ""
  );
  const [showCustomInput, setShowCustomInput] = useState(
    !!(initial?.label && !QUICK_LABELS.includes(initial.label))
  );
  const [isDefault, setIsDefault] = useState(initial?.is_default === 1 || initial?.isDefault === true);
  const finalLabel = customLabel.trim() || label;

  // 四个直辖市及港澳：市级和省级同名，自动跳过市级。
  const isMunicipality = ["北京市", "天津市", "上海市", "重庆市", "香港特别行政区", "澳门特别行政区"].includes(province);
  // 六个直接地区保存时使用 city = province。
  const effectiveCity = isMunicipality ? province : city;
  const handleSave = () => {
    if (saving) return;
    setSaveAttempted(true);
    const result = validateD36Address({ name, phone, province, city: effectiveCity, district, detail, label: finalLabel, isDefault }, initial);
    setValidationMessage(result.success ? "" : result.message);
    if (!result.success) { toast.error(result.message); return; }
    onSave(result.address);
  };

  return (
    <div className="miban-architecture-d37 space-y-3" aria-busy={saving}>
      <D37LiveStatus>{saving ? "地址保存中" : ""}</D37LiveStatus>
      {validationMessage && <p role="alert" className="text-[12px] text-red-500">{validationMessage}</p>}
      {/* 标签选择 */}
      <div className="space-y-2">
        <div className="flex gap-2 overflow-x-auto">
          {QUICK_LABELS.map(l => (
            <button
              key={l}
              type="button"
              aria-pressed={label === l && !customLabel.trim()}
              onClick={() => { setLabel(l); setCustomLabel(""); }}
              className="flex-shrink-0 px-3 py-1.5 rounded-full text-[12px] font-medium transition-all"
              style={{
                background: label === l && !customLabel.trim() ? "#FF6900" : "#F5F5F5",
                color: label === l && !customLabel.trim() ? "#fff" : "#666",
              }}
            >
              {l}
            </button>
          ))}
          <button
              type="button"
              aria-expanded={showCustomInput}
              aria-controls={`${fieldId}-custom-label`}
              onClick={() => { setShowCustomInput(v => !v); if (showCustomInput) setCustomLabel(""); }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-medium transition-all"
              style={{
                background: showCustomInput ? "#FF6900" : "#F5F5F5",
                color: showCustomInput ? "#fff" : "#666",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              自定义
            </button>
        </div>
        {showCustomInput && (
          <label className="block text-[12px] text-gray-600" htmlFor={`${fieldId}-custom-label`}>自定义地址标签
          <input
            id={`${fieldId}-custom-label`}
            value={customLabel}
            onChange={e => setCustomLabel(e.target.value)}
            placeholder="输入标签名（如：张三的家）"
            maxLength={20}
            autoFocus
            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-[13px] outline-none"
            style={{ borderColor: "#FF6900" }}
          />
          </label>
        )}
      </div>

      {/* 姓名 + 手机 */}
      <div className="flex gap-2">
        <label className="w-0 flex-1 min-w-0 text-[12px] text-gray-600" htmlFor={`${fieldId}-name`}>收货人姓名
        <input
          id={`${fieldId}-name`} autoComplete="name"
          value={name} onChange={e => setName(e.target.value)}
          placeholder="收货人姓名"
          className="w-full min-w-0 border border-gray-200 rounded-xl px-3 py-2.5 text-[16px]"
        />
        </label>
        <label className="w-0 flex-1 min-w-0 text-[12px] text-gray-600" htmlFor={`${fieldId}-phone`}>手机号码
        <input
          id={`${fieldId}-phone`} autoComplete="tel" inputMode="tel"
          aria-invalid={Boolean((phone || saveAttempted) && phoneError)}
          aria-describedby={(phone || saveAttempted) && phoneError ? `${fieldId}-phone-error` : undefined}
          value={phone} onChange={e => setPhone(e.target.value)}
          placeholder="手机号码" type="tel"
          className="w-full min-w-0 border border-gray-200 rounded-xl px-3 py-2.5 text-[16px]"
        />
        </label>
      </div>
      {(phone || saveAttempted) && phoneError && <p id={`${fieldId}-phone-error`} role="alert" className="text-[12px] text-red-500">{phoneError}</p>}

      {/* 省市区三级联动 */}
      <label className="block text-[12px] text-gray-600" htmlFor={`${fieldId}-province`}>省/直辖市/自治区</label>
      <select
        id={`${fieldId}-province`} autoComplete="address-level1"
        value={province}
        onChange={e => { setProvince(e.target.value); setCity(""); setDistrict(""); }}
        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-[14px] outline-none bg-white"
      >
        <option value="">选择省/直辖市/自治区</option>
        {withCurrentRegionOption(provinces, province).map(p => <option key={p} value={p}>{p}</option>)}
      </select>

      {/* 直辖市及港澳跳过市级，直接选区县 */}
      {!isMunicipality ? (
        <div className="flex gap-2">
          <label className="w-0 flex-1 min-w-0 text-[12px] text-gray-600" htmlFor={`${fieldId}-city`}>市/地区
          <select
            id={`${fieldId}-city`} autoComplete="address-level2"
            value={city}
            onChange={e => { setCity(e.target.value); setDistrict(""); }}
            disabled={!province}
            className="w-full min-w-0 border border-gray-200 rounded-xl px-3 py-2.5 text-[16px] bg-white disabled:opacity-40"
          >
            <option value="">选择市/地区</option>
            {withCurrentRegionOption(getCities(province), city).map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          </label>
          <label className="w-0 flex-1 min-w-0 text-[12px] text-gray-600" htmlFor={`${fieldId}-district`}>区/县
          <select
            id={`${fieldId}-district`} autoComplete="address-level3"
            value={district}
            onChange={e => setDistrict(e.target.value)}
            disabled={!city}
            className="w-full min-w-0 border border-gray-200 rounded-xl px-3 py-2.5 text-[16px] bg-white disabled:opacity-40"
          >
            <option value="">选择区/县</option>
            {withCurrentRegionOption(getDistricts(province, city), district).map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          </label>
        </div>
      ) : (
        <label className="block text-[12px] text-gray-600" htmlFor={`${fieldId}-district`}>区/县
        <select
          id={`${fieldId}-district`} autoComplete="address-level3"
          value={district}
          onChange={e => setDistrict(e.target.value)}
          disabled={!province}
          className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-[14px] outline-none bg-white disabled:opacity-40"
        >
          <option value="">选择区/县</option>
          {withCurrentRegionOption(getDistricts(province, province), district).map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        </label>
      )}

      {/* 详细地址 */}
      <label className="block text-[12px] text-gray-600" htmlFor={`${fieldId}-detail`}>详细地址</label>
      <input
        id={`${fieldId}-detail`} autoComplete="street-address"
        value={detail} onChange={e => setDetail(e.target.value)}
        placeholder="详细地址（街道、楼栋、门牌号）"
        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-[14px] outline-none"
      />

      {/* 设为默认 */}
      <button
        type="button"
        aria-pressed={isDefault}
        onClick={() => setIsDefault(v => !v)}
        className="flex items-center gap-2 text-[13px] text-gray-600"
      >
        <div
          className="w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all"
          style={{ borderColor: isDefault ? "#FF6900" : "#DDD", background: isDefault ? "#FF6900" : "transparent" }}
        >
          {isDefault && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
        </div>
        设为默认地址
      </button>

      {/* 按钮 */}
      <div className="flex gap-2 pt-1">
        <button
          onClick={onCancel}
          className="flex-1 py-3 rounded-xl border border-gray-200 text-[14px] font-semibold text-gray-600 active:scale-95 transition-transform"
        >
          取消
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex-1 py-3 rounded-xl text-[14px] font-bold text-white active:scale-95 transition-transform disabled:opacity-40"
          style={{ background: "#FF6900" }}
        >
          {saving ? "保存中…" : "保存地址"}
        </button>
      </div>
    </div>
  );
}

// ─── 地址卡片 ─────────────────────────────────────────────────────────────────
function AddressCard({ addr, onEdit, onDelete, onSetDefault, selectable, selected, recentlyUsed, onSelect }: {
  addr: any;
  onEdit?: () => void;
  onDelete?: () => void;
  onSetDefault?: () => void;
  selectable?: boolean;
  selected?: boolean;
  recentlyUsed?: boolean;
  onSelect?: (addr: any) => void;
}) {
  const ContentTag = selectable ? "button" : "div";
  return (
    <div className={`miban-architecture-d37 bg-white rounded-2xl p-4 shadow-sm border transition-all ${selected ? "border-orange-400 ring-2 ring-orange-100" : addr.is_default ? "border-orange-200" : "border-gray-100"}`}>
      <ContentTag
        type={selectable ? "button" : undefined}
        onClick={selectable ? () => onSelect?.(addr) : undefined}
        aria-pressed={selectable ? Boolean(selected) : undefined}
        className={`flex w-full items-start justify-between gap-3 text-left ${selectable ? "cursor-pointer active:scale-[0.99]" : ""}`}
      >
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1">
            <span className="text-[14px] font-bold text-black whitespace-nowrap">{addr.name}</span>
            <span className="text-[12px] text-gray-500 whitespace-nowrap">{addr.phone}</span>
            <span
              className="flex shrink-0 items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium"
              style={{ background: "#FFF3EC", color: "#FF6900" }}
            >
              {LABEL_ICON[addr.label] ?? null}
              {addr.label}
            </span>
            {addr.is_default === 1 && (
              <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-orange-50 text-orange-500">默认</span>
            )}
            {recentlyUsed && (
              <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-500">最近使用</span>
            )}
          </div>
          <p className="text-[13px] text-gray-500 leading-relaxed">
            {addr.province}{addr.city !== addr.province ? addr.city : ""}{addr.district} {addr.detail}
          </p>
        </div>
        {selectable && (selected ? (
          <span className="mt-0.5 flex shrink-0 items-center gap-1 rounded-full bg-orange-500 px-2 py-1 text-[10px] font-semibold text-white">
            <Check className="w-3 h-3" strokeWidth={3} /> 当前使用
          </span>
        ) : (
          <ChevronRight aria-hidden="true" className="w-4 h-4 text-gray-300 flex-shrink-0 mt-1" />
        ))}
      </ContentTag>

      <div className="flex items-center gap-3 mt-3 pt-3 border-t border-gray-50">
        {addr.is_default !== 1 && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onSetDefault?.(); }}
            className="text-[12px] text-gray-400 hover:text-orange-500 transition-colors"
          >
            设为默认
          </button>
        )}
        <div className="flex-1" />
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onEdit?.(); }}
          className="flex items-center gap-1 text-[12px] text-gray-400 hover:text-black transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" /> 编辑
        </button>
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onDelete?.(); }}
          className="flex items-center gap-1 text-[12px] text-red-400 hover:text-red-600 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" /> 删除
        </button>
      </div>
    </div>
  );
}

// ─── 地址簿主组件 ─────────────────────────────────────────────────────────────
// mode: "manage" = 我的页面管理模式; "select" = 下单时选择模式
export default function AddressBook({
  mode = "manage",
  selectedId,
  showSelectHeading = true,
  showSelectHint = true,
  onSelect,
}: {
  mode?: "manage" | "select";
  selectedId?: string | number;
  showSelectHeading?: boolean;
  showSelectHint?: boolean;
  onSelect?: (addr: any) => void;
}) {
  const utils = mtrpc.useUtils();
  const addressQuery = mtrpc.address.list.useQuery();
  const { data: addresses, isLoading } = addressQuery;
  const addressState = getD35ReadState(addressQuery, addresses?.length === 0);
  const addMut = mtrpc.address.add.useMutation({
    onSuccess: () => { utils.address.list.invalidate(); toast.success("地址已保存"); setAnnouncement("地址已保存"); setShowForm(false); },
    onError: (e) => { const message = formatMibanCheckoutError(e, "地址保存失败，请稍后再试"); setAnnouncement(message); toast.error(message); },
  });
  const updateMut = mtrpc.address.update.useMutation({
    onSuccess: () => { utils.address.list.invalidate(); toast.success("地址已更新"); setAnnouncement("地址已更新"); setEditAddr(null); },
    onError: (e) => { const message = formatMibanCheckoutError(e, "地址更新失败，请稍后再试"); setAnnouncement(message); toast.error(message); },
  });
  const deleteMut = mtrpc.address.delete.useMutation({
    onSuccess: () => { utils.address.list.invalidate(); toast.success("地址已删除"); setAnnouncement("地址已删除"); },
    onError: (e) => { const message = formatMibanCheckoutError(e, "地址删除失败，请稍后再试"); setAnnouncement(message); toast.error(message); },
  });
  const setDefaultMut = mtrpc.address.setDefault.useMutation({
    onSuccess: () => { utils.address.list.invalidate(); toast.success("已设为默认地址"); setAnnouncement("已设为默认地址"); },
    onError: (e) => { const message = formatMibanCheckoutError(e, "默认地址设置失败，请稍后再试"); setAnnouncement(message); toast.error(message); },
  });

  const [announcement, setAnnouncement] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editAddr, setEditAddr] = useState<any>(null);

  if (isLoading) return (
    <div className="miban-architecture-d37 space-y-3" aria-busy="true">
      <D37LiveStatus>收货地址加载中</D37LiveStatus>
      <D35ReadStatus query={addressQuery} label="地址列表" />
      {[1,2].map(i => <div key={i} className="h-24 bg-gray-100 rounded-2xl animate-pulse" />)}
    </div>
  );

  const list = addresses ?? [];
  const canSelect = canUseAddressForSelection(addressState);
  const canRenderList = mode === "select" ? canSelect : addressState.canUseForAction;
  const latestUsedId = list.find((addr: any) => addr.last_used_at)?.id;

  return (
    <div className="miban-architecture-d37 space-y-3">
      <D37LiveStatus>{announcement}</D37LiveStatus>
      <D35ReadStatus query={addressQuery} label="地址列表" empty={addresses?.length === 0} />
      {mode === "select" && !showForm && !editAddr && list.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-[12px] font-semibold text-orange-500"
          >
            <Plus className="h-3.5 w-3.5" /> 新增地址
          </button>
        </div>
      )}
      {/* 选择模式标题 */}
      {mode === "select" && (showSelectHeading || showSelectHint) && (
        <div className="mb-1">
          {showSelectHeading && <p className="text-[13px] font-semibold text-black">选择收货地址</p>}
          {showSelectHint && <p className="mt-0.5 text-[11px] text-gray-400">点击地址即可用于本单</p>}
        </div>
      )}

      {/* 地址列表 */}
      {addressState.kind === "empty" && !showForm && (
        <div className="flex flex-col items-center py-10 text-center">
          <MapPin className="w-10 h-10 mb-3 text-gray-200" />
          <p className="text-[13px] text-gray-400 mb-4">还没有保存的地址</p>
        </div>
      )}

      {canRenderList && list.map((addr: any) => (
        <div key={addr.id}>
          {editAddr?.id === addr.id ? (
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-orange-200">
              <p className="text-[13px] font-semibold text-black mb-3">编辑地址</p>
              <AddressForm
                initial={editAddr}
                onSave={(data) => updateMut.mutate({ id: String(addr.id), ...data })}
                onCancel={() => setEditAddr(null)}
                saving={updateMut.isPending}
              />
            </div>
          ) : (
            <AddressCard
              addr={addr}
              selectable={mode === "select" && canSelect}
              selected={String(addr.id) === String(selectedId ?? "")}
              recentlyUsed={String(addr.id) === String(latestUsedId ?? "")}
              onSelect={canSelect ? onSelect : undefined}
              onEdit={() => setEditAddr(addr)}
              onDelete={() => {
                if (confirm(addr.is_default === 1 ? "确认删除默认地址？删除后不会自动替换，请在下次付款前重新选择并确认收货地址。" : "确认删除这个地址？")) deleteMut.mutate({ id: String(addr.id) });
              }}
              onSetDefault={() => setDefaultMut.mutate({ id: String(addr.id) })}
            />
          )}
        </div>
      ))}

      {/* 新增表单 */}
      {showForm && (
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-orange-200">
          <p className="text-[13px] font-semibold text-black mb-3">新增地址</p>
          <AddressForm
            onSave={(data) => addMut.mutate(data)}
            onCancel={() => setShowForm(false)}
            saving={addMut.isPending}
          />
        </div>
      )}

      {/* 新增按钮 */}
      {!showForm && (mode === "manage" || list.length === 0) && (
        <button
          onClick={() => setShowForm(true)}
          className="w-full py-[15px] rounded-xl text-[15px] font-bold text-white tracking-wide active:scale-[0.98] transition-transform flex items-center justify-center gap-2"
          style={{ background: "#FF6900" }}
        >
          <Plus className="w-5 h-5" />
          {list.length === 0 ? "添加收货地址" : "新增地址"}
        </button>
      )}
    </div>
  );
}
