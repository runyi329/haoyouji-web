import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ActivityConflict } from "./activityConflicts";

type Props = {
  open: boolean;
  title?: string;
  conflicts: ActivityConflict[];
  onClose: () => void;
};

export default function ActivityConflictDialog({
  open,
  title = "商品活动冲突",
  conflicts,
  onClose,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={next => !next && onClose()}>
      <DialogContent className="miban-benefits miban-benefits-dialog max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-gray-900">
            {title}
          </DialogTitle>
          <DialogDescription className="text-sm text-gray-500">
            一个商品同一时间只能参加一个活动。请先停用或取消下列活动，再重新选择商品。
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[55vh] space-y-3 overflow-y-auto py-1">
          {conflicts.map(conflict => (
            <div
              key={conflict.id}
              className="rounded-lg border border-red-200 bg-red-50/70 p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900">
                  {conflict.name}
                </p>
                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] text-red-600 ring-1 ring-red-200">
                  {conflict.typeLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-700">
                {conflict.value} · {conflict.scope}
              </p>
              {conflict.userName ? (
                <p className="mt-1 text-xs text-gray-500">
                  适用用户：{conflict.userName}
                </p>
              ) : null}
              {conflict.starts || conflict.ends ? (
                <p className="mt-1 text-[11px] text-gray-400">
                  {conflict.starts || "长期"} 起
                  {conflict.ends ? ` · 至 ${conflict.ends}` : " · 长期有效"}
                </p>
              ) : null}
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button type="button" className="w-full" onClick={onClose}>
            我知道了
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
