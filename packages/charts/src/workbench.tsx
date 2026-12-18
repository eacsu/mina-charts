import { useEffect, useState, useRef, type RefObject } from "react";
import { Button } from "@eacsu/mina-ui";

export function useValue<T>(
  value: T | undefined,
  initial: T,
  change?: (value: T) => void,
): [T, (next: T) => void] {
  const [local, set] = useState(initial);
  return [
    value === undefined ? local : value,
    (next) => {
      if (value === undefined) set(next);
      change?.(next);
    },
  ];
}

export function useFrame<T extends HTMLElement>(ref: RefObject<T | null>) {
  const [frame, set] = useState({ width: 0, height: 0, top: 0, left: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () =>
      set({
        width: el.clientWidth,
        height: el.clientHeight,
        top: el.scrollTop,
        left: el.scrollLeft,
      });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure);
    measure();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [ref]);
  return frame;
}

export function windowRows(offsets: number[], top: number, height: number) {
  function locate(y: number) {
    let start = 0,
      end = offsets.length - 1;
    while (start < end) {
      const mid = (start + end) >>> 1;
      if (offsets[mid] < y) start = mid + 1;
      else end = mid;
    }
    return start;
  }
  return {
    first: Math.max(0, locate(top) - 5),
    end: Math.min(offsets.length - 1, locate(top + height) + 4),
  };
}

export function SplitHandle({
  value,
  onChange,
  horizontal = false,
  label,
  min = 15,
  max = 85,
}: {
  value: number;
  onChange: (v: number) => void;
  horizontal?: boolean;
  label: string;
  min?: number;
  max?: number;
}) {
  const drag = useRef<{ pos: number; size: number; initial: number } | null>(
    null,
  );
  const update = (n: number) => onChange(Math.min(max, Math.max(min, n)));
  return (
    <div
      role="separator"
      aria-label={label}
      tabIndex={0}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-orientation={horizontal ? "horizontal" : "vertical"}
      className="mc-split"
      onKeyDown={(e) => {
        const keys = horizontal
          ? ["ArrowUp", "ArrowDown"]
          : ["ArrowLeft", "ArrowRight"];
        if (keys.includes(e.key)) {
          e.preventDefault();
          update(value + (keys[0] === e.key ? -3 : 3));
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        const p =
          e.currentTarget.closest<HTMLElement>(".mc-time-body") ??
          e.currentTarget.parentElement!;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          pos: horizontal ? e.clientY : e.clientX,
          size: horizontal ? p.clientHeight : p.clientWidth,
          initial: value,
        };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d && e.currentTarget.hasPointerCapture(e.pointerId))
          update(
            d.initial +
              (((horizontal ? e.clientY : e.clientX) - d.pos) * 100) / d.size,
          );
      }}
      onLostPointerCapture={() => (drag.current = null)}
    />
  );
}

export function Notice({
  message,
  retry,
  error = false,
}: {
  message: string;
  retry?: () => void;
  error?: boolean;
}) {
  return (
    <div className="mc-notice" role={error ? "alert" : "status"}>
      {message} {retry && <Button onClick={retry}>重试</Button>}
    </div>
  );
}
