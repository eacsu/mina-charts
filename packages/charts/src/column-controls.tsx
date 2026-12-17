import { useRef, useState } from "react";
import { Button } from "@eacsu/mina-ui";

export function useColumnReorder(
  order: readonly string[],
  canMove: (from: string, to: string) => boolean,
  onReorder: (order: string[]) => void,
) {
  const drag = useRef<{ id: string; pointer: number; target?: string }>(
    undefined,
  );
  const [target, setTarget] = useState<string>();

  function move(from: string, to?: string) {
    if (!to || from === to || !order.includes(to) || !canMove(from, to)) return;
    const next = order.filter((id) => id !== from);
    next.splice(order.indexOf(to), 0, from);
    onReorder(next);
  }

  return {
    target,
    grip(id: string, label: string) {
      return (
        <Button
          type="button"
          variant="ghost"
          className="mc-col-grip"
          aria-label={"移动列 " + label}
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return;
            drag.current = { id, pointer: event.pointerId };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const current = drag.current;
            if (current?.id !== id || current.pointer !== event.pointerId)
              return;
            const table = event.currentTarget.closest("table");
            const cell = document
              .elementFromPoint(event.clientX, event.clientY)
              ?.closest<HTMLElement>("th[data-column-id]");
            const to = cell?.dataset.columnId;
            current.target =
              to &&
              to !== id &&
              cell?.closest("table") === table &&
              canMove(id, to)
                ? to
                : undefined;
            setTarget(current.target);
          }}
          onPointerUp={(event) => {
            if (drag.current?.pointer === event.pointerId)
              move(id, drag.current.target);
          }}
          onLostPointerCapture={() => {
            drag.current = undefined;
            setTarget(undefined);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            move(
              id,
              order[order.indexOf(id) + (event.key === "ArrowLeft" ? -1 : 1)],
            );
          }}
        >
          ⠿
        </Button>
      );
    },
  };
}

export function ColumnResizeHandle({
  label,
  width,
  onWidthChange,
}: {
  label: string;
  width: number;
  onWidthChange: (width: number) => void;
}) {
  const drag = useRef<{ x: number; width: number; pointer: number }>(undefined);
  const resize = (next: number) => onWidthChange(clampColumnWidth(next));
  return (
    <span
      role="separator"
      aria-label={"调整列宽 " + label}
      tabIndex={0}
      aria-orientation="vertical"
      aria-valuemin={95}
      aria-valuemax={700}
      aria-valuenow={width}
      className="mc-col-resize"
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        resize(width + (event.key === "ArrowLeft" ? -16 : 16));
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        drag.current = { x: event.clientX, width, pointer: event.pointerId };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (current?.pointer === event.pointerId)
          resize(current.width + event.clientX - current.x);
      }}
      onLostPointerCapture={() => {
        drag.current = undefined;
      }}
    />
  );
}

export const clampColumnWidth = (width: number) =>
  Math.max(95, Math.min(700, width));
