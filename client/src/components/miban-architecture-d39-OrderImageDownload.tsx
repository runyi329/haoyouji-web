import { useEffect, useState } from "react";
import { OrderCardImageDownload } from "./OrderCardImageDownload";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { prepareMibanD39OrderExportClone, type MibanD39PrivateFields } from "./miban-architecture-d39-image-privacy";

type Props = React.ComponentProps<typeof OrderCardImageDownload> & { privateFields: MibanD39PrivateFields };
export function MibanD39OrderImageDownload({ privateFields, ...props }: Props) {
  const [confirmation, setConfirmation] = useState(false);
  const [privateSelected, setPrivateSelected] = useState(false);
  useEffect(() => { setConfirmation(false); setPrivateSelected(false); }, [props.orderNo, props.currentUser?.id]);
  return <span data-card-export-hide="true" className="inline-flex flex-wrap items-center gap-1">
    <OrderCardImageDownload {...props} orderNo="脱敏" filenamePrefix={`${props.filenamePrefix ?? "订单"}-脱敏分享`} previewHint="始终脱敏分享：收货人、电话、地址、备注及编号均隐藏，保留原头像和下单时间。"
      prepareExportClone={root => prepareMibanD39OrderExportClone(root, privateFields, "share")} />
    <button type="button" className="min-h-7 rounded-[3px] px-1 text-[10px] text-gray-500 underline" onClick={() => { setPrivateSelected(false); setConfirmation(true); }}>完整自存</button>
    {privateSelected && <OrderCardImageDownload {...props} buttonLabel="生成完整自存图" filenamePrefix={`${props.filenamePrefix ?? "订单"}-完整自存`} downloadOnly
      previewTitle="完整自存图片（含私密资料）" previewHint="含完整收货人、电话、地址和备注，仅下载到本机；请勿转发，保存后会清除本次确认。"
      onPreviewClosed={() => setPrivateSelected(false)} prepareExportClone={root => prepareMibanD39OrderExportClone(root, privateFields, "private", privateSelected)} />}
    <AlertDialog open={confirmation} onOpenChange={setConfirmation}>
      <AlertDialogContent className="w-[calc(100%-2rem)] max-w-[440px]"><AlertDialogHeader><AlertDialogTitle>确认完整自存</AlertDialogTitle>
        <AlertDialogDescription>完整图片含收货人、电话、完整地址和备注。仅用于本人保存；不要发到群聊或交给他人。选择不会改变默认脱敏分享版。</AlertDialogDescription>
      </AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>保持脱敏</AlertDialogCancel><AlertDialogAction onClick={() => setPrivateSelected(true)}>我理解，仅完整自存</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </span>;
}
