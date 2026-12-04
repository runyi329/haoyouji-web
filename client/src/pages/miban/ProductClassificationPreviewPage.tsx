import { ChevronLeft, FlaskConical } from "lucide-react";
import { useLocation } from "wouter";
import ProductClassificationPanel from "./ProductClassificationPanel";

/** 仅开发热链接使用；生产构建不会注册此路由，避免公开后台入口。 */
export default function ProductClassificationPreviewPage() {
  const [, setLocation] = useLocation();
  return (
    <div className="min-h-screen bg-[#F8F6F3]">
      <header className="border-b border-gray-100 bg-white px-4 pb-3 pt-4">
        <div className="mx-auto flex max-w-[480px] items-center gap-3">
          <button type="button" onClick={() => setLocation("/p/proj_hzxm2t/limited?categoryPreview=1")}
            aria-label="返回限时商品列表"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-500">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[17px] font-bold text-black">管理中心</h1>
            <p className="text-[11px] text-gray-400">产品分类管理 · 开发预览</p>
          </div>
          <span className="flex items-center gap-1 rounded-full bg-orange-50 px-2 py-1 text-[9px] font-semibold text-orange-600">
            <FlaskConical className="h-3 w-3" />预览
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-[480px] px-4 py-4 pb-16">
        <ProductClassificationPanel />
      </main>
    </div>
  );
}
