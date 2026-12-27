/**
 * 减肥积分获得飘出动画：打卡成功后屏幕中央弹出 “+10 积分” 与奖励列表
 */
import { useEffect, useState } from "react";
import { Star } from "lucide-react";

export type Earned = { source: string; points: number; label: string };

const KEYFRAMES = `
@keyframes dietEarnPop { 0% { transform: scale(0.6) translateY(10px); opacity: 0; } 25% { transform: scale(1.08) translateY(0); opacity: 1; } 40% { transform: scale(1); } 80% { opacity: 1; } 100% { transform: scale(1) translateY(-24px); opacity: 0; } }
`;

export function DietEarnFloat({ items, onClose }: { items: Earned[] | null; onClose: () => void }) {
  useEffect(() => {
    if (!items?.length) return;
    const t = setTimeout(onClose, 2200);
    return () => clearTimeout(t);
  }, [items, onClose]);
  if (!items?.length) return null;
  const total = items.reduce((s, i) => s + i.points, 0);
  return (
    <div className="fixed inset-0 z-[200] pointer-events-none flex items-start justify-center pt-[28vh]">
      <style>{KEYFRAMES}</style>
      <div
        className="rounded-3xl bg-white/95 shadow-xl border border-[#CDE6B0] px-6 py-5 text-center min-w-[200px]"
        style={{ animation: "dietEarnPop 2.2s ease-out forwards" }}
      >
        <div className="mx-auto w-12 h-12 rounded-full bg-[#6BAE2E] flex items-center justify-center">
          <Star className="w-6 h-6 text-white" fill="white" />
        </div>
        <div className="mt-2.5 text-3xl font-bold text-[#5E9E25]">+{total}</div>
        <div className="text-xs text-gray-500 -mt-0.5">积分</div>
        <div className="mt-2 space-y-0.5">
          {items.map((i, idx) => (
            <div key={idx} className="text-xs text-gray-700">
              {i.label} <span className="text-[#5E9E25] font-medium">+{i.points}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function useEarnFloat() {
  const [items, setItems] = useState<Earned[] | null>(null);
  const close = () => setItems(null);
  return { items, setItems, close };
}
