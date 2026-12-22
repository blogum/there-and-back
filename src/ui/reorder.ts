import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

const HOLD_MS = 320;

/**
 * Drag to reorder, for a list or a wrapping grid. Direct children need a `data-id`.
 * A `.grip` inside a child drags at once; elsewhere a mouse drags after a few pixels and a
 * finger after a short hold, so scrolling and tapping still work.
 */
export function useReorder<T extends HTMLElement>(onOrder: (ids: string[]) => void) {
  const ref = useRef<T>(null);
  const latest = useRef(onOrder);
  latest.current = onOrder;
  useEffect(() => attach(ref.current!, (ids) => latest.current(ids)), []);
  return ref;
}

interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
}

function attach(list: HTMLElement, onOrder: (ids: string[]) => void): () => void {
  let item: HTMLElement | null = null; // pressed, maybe not dragging yet
  let pointer = -1;
  let touch = false;
  let hold = 0;
  let from = { x: 0, y: 0 }; // page position of the press
  let at = { x: 0, y: 0 }; // latest screen position
  let items: HTMLElement[] = [];
  let slots: Slot[] = [];
  let start = 0;
  let to = 0;
  let dragging = false;
  let swallowClick = false;
  let scroller = 0;

  const begin = () => {
    clearTimeout(hold);
    if (!item || dragging) return;
    items = [...list.children] as HTMLElement[];
    if (items.length < 2) return;
    slots = items.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
    });
    start = to = items.indexOf(item);
    dragging = true;
    list.dataset.sorting = '';
    item.dataset.dragging = '';
    navigator.vibrate?.(12);
    move();
  };

  const move = () => {
    if (!dragging || !item) return;
    const dx = at.x + scrollX - from.x;
    const dy = at.y + scrollY - from.y;
    item.style.transform = `translate(${dx}px, ${dy}px) scale(1.03)`;
    const own = slots[start]!;
    const cx = own.x + own.w / 2 + dx;
    const cy = own.y + own.h / 2 + dy;
    const gap = (s: Slot) => Math.hypot(s.x + s.w / 2 - cx, s.y + s.h / 2 - cy);
    const next = slots.reduce((best, s, i) => (gap(s) < gap(slots[best]!) ? i : best), 0);
    if (next !== to) {
      to = next;
      items.forEach((el, i) => {
        if (i === start) return;
        let k = i;
        if (i > start && i <= to) k = i - 1;
        else if (i < start && i >= to) k = i + 1;
        const [a, b] = [slots[i]!, slots[k]!];
        el.style.transform = k === i ? '' : `translate(${b.x - a.x}px, ${b.y - a.y}px)`;
      });
    }
    // Near the top or bottom edge, keep scrolling until the pointer moves away.
    const by = at.y < 80 ? -9 : at.y > innerHeight - 100 ? 9 : 0;
    clearTimeout(scroller);
    if (by) {
      scroller = window.setTimeout(() => {
        const before = scrollY;
        scrollBy(0, by);
        if (scrollY !== before) move();
      }, 16);
    }
  };

  const end = (keep: boolean) => {
    clearTimeout(hold);
    clearTimeout(scroller);
    const el = item;
    item = null;
    pointer = -1;
    if (!dragging || !el) return;
    dragging = false;
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 60);
    const was = el.getBoundingClientRect();
    delete list.dataset.sorting;
    for (const x of items) x.style.transform = '';
    if (keep && to !== start) {
      const ids = items.map((x) => x.dataset.id!);
      ids.splice(to, 0, ...ids.splice(start, 1));
      flushSync(() => onOrder(ids));
    }
    delete el.dataset.dragging;
    const now = el.getBoundingClientRect();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate(
        [{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px)` }, { transform: 'none' }],
        { duration: 180, easing: 'ease-out' },
      );
    }
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || item) return;
    const target = e.target as Element;
    item = [...list.children].find((c) => c.contains(target)) as HTMLElement | null ?? null;
    if (!item) return;
    pointer = e.pointerId;
    touch = e.pointerType === 'touch';
    at = { x: e.clientX, y: e.clientY };
    from = { x: at.x + scrollX, y: at.y + scrollY };
    if (target.closest('.grip')) begin();
    else if (touch) hold = window.setTimeout(begin, HOLD_MS);
  };
  const onMove = (e: PointerEvent) => {
    if (!item || e.pointerId !== pointer) return;
    at = { x: e.clientX, y: e.clientY };
    if (dragging) return move();
    if (Math.hypot(at.x + scrollX - from.x, at.y + scrollY - from.y) < 7) return;
    if (touch) {
      clearTimeout(hold); // it is a scroll
      item = null;
    } else begin();
  };
  const onUp = (e: PointerEvent) => e.pointerId === pointer && end(true);
  const onCancel = (e: PointerEvent) => e.pointerId === pointer && end(false);
  const onTouchMove = (e: TouchEvent) => dragging && e.cancelable && e.preventDefault();
  const onClick = (e: Event) => {
    if (!swallowClick) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const onMenu = (e: Event) => (dragging || (touch && item)) && e.preventDefault();
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dragging && end(false);

  list.addEventListener('pointerdown', onDown);
  list.addEventListener('touchmove', onTouchMove, { passive: false });
  list.addEventListener('click', onClick, true);
  list.addEventListener('contextmenu', onMenu);
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onCancel);
  addEventListener('keydown', onKey);
  return () => {
    clearTimeout(hold);
    clearTimeout(scroller);
    list.removeEventListener('pointerdown', onDown);
    list.removeEventListener('touchmove', onTouchMove);
    list.removeEventListener('click', onClick, true);
    list.removeEventListener('contextmenu', onMenu);
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onCancel);
    removeEventListener('keydown', onKey);
  };
}
