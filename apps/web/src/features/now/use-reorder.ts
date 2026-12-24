import { useEffect, useRef, type PointerEvent } from 'react';

/** How far the pointer moves before a press becomes a drag, in pixels. */
const SLOP = 6;

/** Where a dragged row lands: past every other row whose middle it has crossed. */
export function landing(rows: readonly { top: number; height: number }[], from: number, moved: number): number {
  const row = rows[from]!;
  const middle = row.top + row.height / 2 + moved;
  return rows.filter((other, index) => index !== from &&
    other.top + other.height / 2 < middle).length;
}

/**
 * Drags rows of a list with a mouse or a pen. A finger scrolls the page instead; the editor has
 * buttons that do the same for touch and keyboard.
 */
export function useReorder(onDrop: (from: number, to: number) => void) {
  const end = useRef<(() => void) | null>(null);
  useEffect(() => () => end.current?.(), []);
  return (event: PointerEvent<HTMLUListElement>) => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    const rows = [...event.currentTarget.children] as HTMLElement[];
    const from = rows.findIndex((row) => row.contains(event.target as Node));
    if (from < 0 || rows.length < 2) return;
    const boxes = rows.map((row) => ({ top: row.offsetTop, height: row.offsetHeight }));
    const start = event.clientY;
    let to = from;
    let dragging = false;
    const move = ({ clientY }: globalThis.PointerEvent) => {
      const moved = clientY - start;
      if (!dragging && Math.abs(moved) < SLOP) return;
      dragging = true;
      to = landing(boxes, from, moved);
      rows.forEach((row, index) => {
        const shift = index === from ? moved
          : index > from && index <= to ? -boxes[from]!.height
            : index < from && index >= to ? boxes[from]!.height : 0;
        row.style.transform = `translateY(${shift}px)`;
        row.classList.toggle('task--dragged', index === from);
        row.classList.toggle('task--aside', index !== from);
      });
    };
    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', finish);
      end.current = null;
      rows.forEach((row) => {
        row.style.transform = '';
        row.classList.remove('task--dragged', 'task--aside');
      });
    };
    const drop = () => {
      finish();
      if (!dragging) return;
      // Letting go is not a click on the row.
      const swallow = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
      if (to !== from) onDrop(from, to);
    };
    end.current = finish;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', finish);
  };
}
