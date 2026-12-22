import { Children, useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  /** 当前顺序的账本 id，与 children 一一对应 */
  ids: number[];
  disabled?: boolean;
  onReorder: (newIds: number[]) => void;
  children: ReactNode;
};

// iOS 上用户习惯先按住再慢慢往上滑，长按判定太短/位移阈值太小会把正常滚动误判成长按拖动，
// 导致页面“按住才能滑、松手又弹回”。这里放宽长按时长与位移阈值，并在页面滚动时取消。
const LONG_PRESS_MS = 600;
const CANCEL_MOVE_PX = 12;
const GAP = 12;

type DragState = {
  pointerId: number;
  id: number;
  startX: number;
  startY: number;
  origIndex: number;
  overIndex: number;
  rects: { top: number; height: number }[];
  itemH: number;
  activated: boolean;
  timer: number | null;
  scrollStart: number;
};

const BLOCK_OPTS: AddEventListenerOptions = { passive: false };
const blockTouch = (e: TouchEvent) => {
  if (dragRefActivated) e.preventDefault();
};
let dragRefActivated = false;

/**
 * 移动端长按拖动排序列表：DOM 顺序保持不变，激活后用 transform 平移卡片，
 * 松手时回调新顺序。手指移动超过阈值（未激活）则放弃，保留页面滚动。
 */
export default function LedgerSortableList({ ids, disabled, onReorder, children }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const suppressClickUntil = useRef(0);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [offsetY, setOffsetY] = useState(0);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [rectH, setRectH] = useState<number[]>([]);

  // 页面滚动中（包括惯性滚动）按住时，不触发长按拖动
  useEffect(() => {
    const cancelPending = () => {
      const d = dragRef.current;
      if (d && !d.activated) {
        if (d.timer) window.clearTimeout(d.timer);
        dragRef.current = null;
      }
    };
    window.addEventListener("scroll", cancelPending, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", cancelPending, { capture: true });
  }, []);

  const itemEls = () => {
    const root = containerRef.current;
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLElement>(":scope > [data-sortable-id]"));
  };

  const reset = () => {
    const d = dragRef.current;
    if (d?.timer) window.clearTimeout(d.timer);
    dragRef.current = null;
    dragRefActivated = false;
    window.removeEventListener("touchmove", blockTouch, BLOCK_OPTS);
    try { document.body.classList.remove("ledger-sorting"); } catch {}
    setActiveId(null);
    setOffsetY(0);
    setOverIndex(null);
    setRectH([]);
  };

  const activate = (pointerId: number) => {
    const d = dragRef.current;
    const root = containerRef.current;
    if (!d || !root) return;
    const els = itemEls();
    const idx = els.findIndex((el) => Number(el.dataset.sortableId) === d.id);
    if (idx < 0) { reset(); return; }
    const rects = els.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top, height: r.height }; });
    d.activated = true;
    d.origIndex = idx;
    d.overIndex = idx;
    d.rects = rects;
    d.itemH = rects[idx].height + GAP;
    d.timer = null;
    dragRefActivated = true;
    try { root.setPointerCapture(pointerId); } catch {}
    try { document.body.classList.add("ledger-sorting"); } catch {}
    d.scrollStart = window.scrollY;
    // 长按激活后阻止页面滚动（移动端浏览器在 pointerdown 时已锁定 touch-action，必须拦截 touchmove）
    window.addEventListener("touchmove", blockTouch, BLOCK_OPTS);
    setRectH(rects.map((r) => r.height));
    setOverIndex(idx);
    setActiveId(d.id);
    try { navigator.vibrate?.(12); } catch {}
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled || dragRef.current || e.button > 0) return;
    if (e.pointerType === "touch" && e.isPrimary === false) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, a, input, select, textarea, [data-no-drag]")) return;
    const el = target.closest("[data-sortable-id]") as HTMLElement | null;
    if (!el) return;
    const id = Number(el.dataset.sortableId);
    const idx = idsRef.current.indexOf(id);
    if (idx < 0) return;
    const d: DragState = { pointerId: e.pointerId, id, startX: e.clientX, startY: e.clientY, origIndex: idx, overIndex: idx, rects: [], itemH: 0, activated: false, timer: null, scrollStart: 0 };
    d.timer = window.setTimeout(() => { if (dragRef.current === d) activate(e.pointerId); }, LONG_PRESS_MS);
    dragRef.current = d;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.activated) {
      if (Math.abs(e.clientX - d.startX) > CANCEL_MOVE_PX || Math.abs(e.clientY - d.startY) > CANCEL_MOVE_PX) reset();
      return;
    }
    e.preventDefault();
    const dy = e.clientY - d.startY;
    setOffsetY(dy);
    // 拖到屏幕边缘时自动滚动列表
    const py = e.clientY;
    const vh = window.innerHeight;
    if (py < 90) window.scrollBy(0, -12);
    else if (py > vh - 110) window.scrollBy(0, 12);
    const scrollDelta = window.scrollY - d.scrollStart;
    const center = (i: number) => d.rects[i].top - scrollDelta + d.rects[i].height / 2;
    let target = d.origIndex;
    for (let i = 0; i < d.origIndex; i++) {
      if (py < center(i)) { target = i; break; }
    }
    if (target === d.origIndex) {
      for (let i = d.origIndex + 1; i < d.rects.length; i++) {
        if (py > center(i)) target = i; else break;
      }
    }
    if (target !== d.overIndex) { d.overIndex = target; setOverIndex(target); }
  };

  const finish = () => {
    const d = dragRef.current;
    if (!d) return;
    const wasActive = d.activated;
    const orig = d.origIndex;
    const over = d.overIndex;
    if (wasActive) {
      suppressClickUntil.current = Date.now() + 400;
      if (over !== orig) {
        const next = [...idsRef.current];
        const [moved] = next.splice(orig, 1);
        next.splice(over, 0, moved);
        onReorder(next);
      }
    }
    const root = containerRef.current;
    if (root) { try { root.releasePointerCapture(d.pointerId); } catch {} }
    reset();
  };

  const kids = Children.toArray(children);
  const origIndex = activeId !== null ? ids.indexOf(activeId) : -1;
  const over = overIndex !== null ? overIndex : origIndex;

  return (
    <div
      ref={containerRef}
      className="space-y-3 select-none"
      style={{ touchAction: activeId !== null ? "none" : "pan-y", WebkitTouchCallout: "none" } as React.CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onPointerLeave={(e) => { if (dragRef.current?.activated && e.pointerType === "mouse") finish(); }}
      onClickCapture={(e) => {
        if (Date.now() < suppressClickUntil.current) { e.preventDefault(); e.stopPropagation(); }
      }}
    >
      {ids.map((id, i) => {
        const kid = kids[i];
        let shift = 0;
        if (activeId !== null && id !== activeId) {
          // 每张卡按自身高度让位，避免高度不同的卡片拖动时出现空隙
          if (origIndex < over && i > origIndex && i <= over) shift = -((rectH[i] ?? 0) + GAP);
          else if (origIndex > over && i >= over && i < origIndex) shift = (rectH[i] ?? 0) + GAP;
        }
        const isActive = id === activeId;
        return (
          <div
            key={id}
            data-sortable-id={id}
            style={{
              position: "relative",
              zIndex: isActive ? 40 : undefined,
              transform: isActive ? `translateY(${offsetY}px) scale(1.02)` : shift ? `translateY(${shift}px)` : undefined,
              transition: isActive ? "none" : "transform 0.2s ease",
              boxShadow: isActive ? "0 14px 30px rgba(0,0,0,0.22)" : undefined,
              borderRadius: 16,
              WebkitTouchCallout: "none",
            } as React.CSSProperties}
          >
            {kid}
          </div>
        );
      })}
    </div>
  );
}
