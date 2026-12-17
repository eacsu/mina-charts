import { useEffect, useRef, useState, type PointerEvent } from "react";
import { usePlotArea, useXAxisInverseScale } from "recharts";

type Range = [number, number];

export function useRangeZoom(key: string) {
  const [range, setRange] = useState<Range>();
  useEffect(() => setRange(undefined), [key]);
  return { range, setRange };
}

// The input is already projected and smoothed. Scale the Y axis and tooltips
// from the visible samples only, keeping the original curve values intact.
export function visibleRows<T extends Record<string, number | string>>(
  rows: T[],
  key: string,
  range?: Range,
) {
  if (!range) return rows;
  return rows.filter((row) => {
    const x = row[key];
    return typeof x === "number" && x >= range[0] && x <= range[1];
  });
}

export function ZoomReset({ reset }: { reset: () => void }) {
  return (
    <button type="button" className="chart-zoom-reset" aria-label="重置缩放" title="重置缩放" onClick={reset}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 4v6h6M3.6 10a8.5 8.5 0 1 1 1.7 8" />
      </svg>
    </button>
  );
}

export function RangeZoom({
  rows,
  xKey,
  setRange,
}: {
  rows: Record<string, number | string>[];
  xKey: string;
  setRange: (range?: Range) => void;
}) {
  const plot = usePlotArea();
  const invert = useXAxisInverseScale();
  const target = useRef<SVGRectElement>(null);
  const [drag, setDrag] = useState<{ id: number; start: number; end: number; y: number; moved: boolean }>();
  const pointer = drag?.id;
  useEffect(() => {
    if (pointer === undefined) return;
    function cancel() {
      setDrag(undefined);
      if (pointer !== undefined && target.current?.hasPointerCapture(pointer))
        target.current.releasePointerCapture(pointer);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    }
    window.addEventListener("keydown", escape, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("blur", cancel);
    };
  }, [pointer]);

  if (!plot || !invert || !plot.width) return null;
  const { x, y, width, height } = plot;
  function position(event: PointerEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return x + width * Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
  }
  return (
    <g aria-hidden="true">
      <rect
        ref={target}
        className="chart-zoom-target"
        x={x}
        y={y}
        width={width}
        height={height}
        fill="transparent"
        onPointerDown={(event) => {
          if (event.pointerType !== "mouse" || event.button !== 0 || !event.isPrimary) return;
          const start = position(event);
          event.currentTarget.setPointerCapture(event.pointerId);
          setDrag({ id: event.pointerId, start, end: start, y: event.clientY, moved: false });
        }}
        onPointerMove={(event) => {
          if (drag?.id !== event.pointerId) return;
          const end = position(event);
          const moved = drag.moved || Math.hypot(end - drag.start, event.clientY - drag.y) >= 5;
          setDrag({ ...drag, end, moved });
        }}
        onPointerCancel={() => setDrag(undefined)}
        onLostPointerCapture={() => setDrag(undefined)}
        onPointerUp={(event) => {
          if (drag?.id !== event.pointerId) return;
          setDrag(undefined);
          const end = position(event);
          // A completed drag also fires click, so classify the gesture here.
          if (Math.abs(end - drag.start) < 5) {
            if (!drag.moved && Math.abs(event.clientY - drag.y) < 5) setRange(undefined);
            return;
          }
          const left = invert(Math.min(drag.start, end));
          const right = invert(Math.max(drag.start, end));
          if (typeof left !== "number" || typeof right !== "number") return;
          const selected = visibleRows(rows, xKey, [left, right]);
          if (selected.length < 2) return;
          setRange([Number(selected[0][xKey]), Number(selected[selected.length - 1][xKey])]);
        }}
      />
      {drag && (
        <rect
          className="chart-zoom-selection"
          x={Math.min(drag.start, drag.end)}
          y={y}
          width={Math.abs(drag.start - drag.end)}
          height={height}
          fill="var(--mc-text-secondary)"
          fillOpacity={0.22}
          pointerEvents="none"
        />
      )}
    </g>
  );
}
