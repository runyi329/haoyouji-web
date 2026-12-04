import { useEffect, useRef } from "react";
import { getD36ReceiverError } from "../../../../shared/miban-architecture-d36-address";

/** 不维护第二套地址事实；展示既有收货摘要之后，地址改变/弹层重开立即撤销确认。 */
export function MibanArchitectureD36AddressConfirmation({ name, phone, address, confirmed, onChange }: {
  name: string; phone: string; address: string; confirmed: boolean; onChange: (value: boolean) => void;
}) {
  const error = getD36ReceiverError(name, phone, address);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // 只在收货信息真正变化时撤销确认；父组件重渲染不应把用户刚勾上的确认清掉。
  useEffect(() => { onChangeRef.current(false); }, [name, phone, address]);
  return <div className="mt-3 min-w-0 text-[12px] leading-5">
    {error && <p role="alert" className="mb-2 break-words text-red-600">{error}，请返回修改后再付款。</p>}
    <label className="flex min-h-11 cursor-pointer items-start gap-2 rounded-[4px] border border-gray-200 p-3 text-gray-700">
      <input type="checkbox" checked={confirmed && !error} disabled={!!error} onChange={event => onChange(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-orange-500" />
      <span>我已完整核对收货人、联系电话、省市及必要区县、详细地址，确认无误后付款。</span>
    </label>
  </div>;
}
