import { useState, type ButtonHTMLAttributes } from "react";
import { useReorderDrag } from "./reorder-drag.js";

export function moveSection(order: string[], from: string, to: string) {
  const next = order.filter((id) => id !== from);
  next.splice(order.indexOf(to), 0, from);
  return next;
}

type SectionDrop = { id: string; edge: "before" | "after" };

export function useSectionReorder(
  order: string[],
  onMove: (from: string, to: string) => void,
  canMove?: (from: string, to: string) => boolean,
) {
  const [drop, setDrop] = useState<SectionDrop>();
  return { ...useSectionDrag(order, onMove, canMove, setDrop), drop };
}

// Built-in views only need the final order. Keep the plots out of preview renders.
export function useSectionDrag(
  order: string[],
  onMove: (from: string, to: string) => void,
  canMove?: (from: string, to: string) => boolean,
  onPreview?: (target?: SectionDrop) => void,
) {
  function isTarget(from: string, to: string) {
    return from !== to && order.includes(to) && (canMove?.(from, to) ?? true);
  }

  const { start, scope } = useReorderDrag<SectionDrop>(
    "section",
    (item, { element, after }) => {
      const from = item.dataset.sectionId!;
      const id = element.dataset.sectionId;
      if (id !== undefined && isTarget(from, id)) return { id, edge: after ? "after" : "before" };
    },
    (a, b) => a.id === b.id && a.edge === b.edge,
    (from, target) => onMove(from, target.id),
    onPreview,
  );

  function grip(id: string): ButtonHTMLAttributes<HTMLButtonElement> {
    return {
      onPointerDown: (event) => start(event, id),
      onKeyDown(event) {
        const offset = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        if (!offset) return;
        event.preventDefault();
        const to = order[order.indexOf(id) + offset];
        if (to !== undefined && isTarget(id, to)) onMove(id, to);
      },
    };
  }

  return { grip, scope };
}
