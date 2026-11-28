import { useRef, type ReactNode } from 'react';
import type { R1TableSort } from '@/lib/ledger37-r1-table-sort';

/** Text-only header: mouse double-click and mobile double-tap, never single-click. */
export default function Ledger37R1SortHeader({ field, sort, onSort, children, className = '' }: {
  field: string;
  sort?: R1TableSort;
  onSort: (field: string) => void;
  children: ReactNode;
  className?: string;
}) {
  const previousTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const handledTouchAt = useRef(0);
  const active = sort?.field === field;
  return <div role="columnheader" aria-sort={active ? sort.direction === 'asc' ? 'ascending' : 'descending' : 'none'} className={`min-w-0 ${className}`}>
    <button type="button" data-r1-sort-field={field} data-r1-sort-direction={active ? sort.direction : undefined}
      className="block w-full cursor-default select-none touch-manipulation bg-transparent text-inherit outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#B49A80]"
      style={{ font: 'inherit', textAlign: 'inherit' }}
      onDoubleClick={event => {
        event.preventDefault();
        if (Date.now() - handledTouchAt.current < 650) return;
        previousTap.current = null;
        onSort(field);
      }}
      onPointerUp={event => {
        if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
        const now = Date.now();
        const previous = previousTap.current;
        if (previous && now - previous.time <= 450 && Math.abs(event.clientX - previous.x) <= 24 && Math.abs(event.clientY - previous.y) <= 24) {
          previousTap.current = null;
          handledTouchAt.current = now;
          onSort(field);
        } else previousTap.current = { time: now, x: event.clientX, y: event.clientY };
      }}
      onPointerCancel={() => { previousTap.current = null; }}
      onKeyDown={event => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
          event.preventDefault();
          onSort(field);
        }
      }}
    >{children}</button>
  </div>;
}
