import {
  useEffect,
  useLayoutEffect,
  useRef,
  useReducer,
  type HTMLAttributes,
  type PointerEvent,
} from "react";
import { createPreview, type Destination } from "./reorder-preview.js";

type Drag<T> = {
  id: string;
  pointer: number;
  move: (x: number, y: number) => T | undefined;
  dispose: () => (() => void) | undefined;
};

function scrollParent(item: HTMLElement) {
  for (let el = item.parentElement; el; el = el.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) return el;
  }
  return document.documentElement;
}

// Lift the real chart, keeping its canvas, SVG ids and local theme. Only the empty slot is temporary.
function lift(item: HTMLElement, rect: DOMRect, x: number, y: number) {
  const scale = Math.min(
    item.hasAttribute("data-section-id") ? 0.78 : 0.88,
    (innerWidth * 0.76) / rect.width,
    (innerHeight * 0.48) / rect.height,
  );
  const dx = (x - rect.left) * scale;
  const dy = (y - rect.top) * scale;
  item.style.setProperty("--mc-drag-width", rect.width + "px");
  item.style.setProperty("--mc-drag-height", rect.height + "px");
  item.style.setProperty("--mc-drag-scale", String(scale));
  item.dataset.mcLifted = "";
  return {
    position(x: number, y: number) {
      item.style.setProperty("--mc-drag-offset", `${x - dx}px, ${y - dy}px`);
    },
    restore() {
      delete item.dataset.mcLifted;
      for (const key of ["width", "height", "scale", "offset"]) item.style.removeProperty("--mc-drag-" + key);
    },
  };
}

export function useReorderDrag<T>(
  kind: "panel" | "section",
  hit: (item: HTMLElement, destination: Destination) => T | undefined,
  same: (a: T, b: T) => boolean,
  onMove: (id: string, target: T) => void,
  onPreview?: (target?: T) => void,
) {
  const active = useRef<Drag<T>>(undefined);
  const suppressClick = useRef(false);
  const [, requestLayout] = useReducer((n: number) => n + 1, 0);
  const settle = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    settle.current?.();
    settle.current = undefined;
  });
  const root = `[data-${kind}-scope]`;
  const selector = kind === "panel" ? "[data-panel-card]" : "[data-section-id]";
  const heading = kind === "panel" ? ".panel-heading" : ".run-section-heading";
  useEffect(
    () => () => {
      active.current?.dispose();
    },
    [],
  );

  function finish(commit: boolean) {
    const animate = active.current?.dispose();
    active.current = undefined;
    if (!animate) return;
    onPreview?.();
    // On drop React commits the new order before the final positions can be measured.
    if (commit) {
      settle.current = animate;
      requestLayout();
    } else animate();
  }
  function stop() {
    finish(false);
  }

  function start(event: PointerEvent<HTMLElement>, id: string, handle = event.currentTarget) {
    if (!event.isPrimary || event.button !== 0 || active.current) return;
    const item = handle.closest<HTMLElement>(selector);
    const container = item?.closest(root);
    if (!item || !container) return;
    const { pointerId, clientX: startX, clientY: startY } = event;
    const viewport = scrollParent(item);
    let lifted: ReturnType<typeof lift> | undefined;
    let preview: ReturnType<typeof createPreview> | undefined;
    let previous: T | undefined;
    let frame = 0;

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") stop();
    }
    const move = (x: number, y: number): T | undefined => {
      if (!lifted || !preview) {
        if (Math.hypot(x - startX, y - startY) < 5) return;
        preview = createPreview(container, kind, item, startX, startY);
        lifted = lift(item, preview.origin, startX, startY);
        suppressClick.current = true;
      }
      lifted.position(x, y);
      const destination = preview.locate(x, y);
      const target = destination && hit(item, destination);
      if (previous !== target && !(previous && target && same(previous, target))) {
        preview.place(target ? destination : undefined);
        previous = target;
        onPreview?.(target);
      }

      cancelAnimationFrame(frame);
      const bounds = viewport.getBoundingClientRect();
      const top = Math.max(0, bounds.top);
      const bottom = Math.min(innerHeight, bounds.bottom);
      const speed = Math.max(0, y - bottom + 56) - Math.max(0, top + 56 - y);
      if (speed && y >= top && y <= bottom && x >= bounds.left && x <= bounds.right) {
        frame = requestAnimationFrame(() => {
          const before = viewport.scrollTop;
          viewport.scrollTop += Math.sign(speed) * Math.ceil(Math.abs(speed) / 5);
          if (before !== viewport.scrollTop) move(x, y);
        });
      }
      return target;
    };

    handle.setPointerCapture(pointerId);
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", stop);
    active.current = {
      id,
      pointer: pointerId,
      move,
      dispose() {
        cancelAnimationFrame(frame);
        window.removeEventListener("keydown", escape);
        window.removeEventListener("blur", stop);
        const animate = preview?.finish();
        lifted?.restore();
        if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
        return animate;
      },
    };
  }

  const scope: HTMLAttributes<HTMLDivElement> = {
    onPointerDownCapture() {
      suppressClick.current = false;
    },
    onPointerDown(event) {
      const node = event.target as Element;
      // Keep touch scrolling over plots and leave custom panel bodies to the host.
      const area =
        kind === "panel" && event.pointerType === "mouse"
          ? ".panel-heading, [data-panel-drag-body]"
          : heading;
      const handle = node.closest<HTMLElement>(area);
      if (!handle || handle.closest(root) !== event.currentTarget) return;
      if (
        node.closest(
          "button:not(.run-section-toggle), a, input, select, textarea, summary, [role=button], [contenteditable], .chart-legend, .panel-menu",
        )
      )
        return;
      const item = handle.closest<HTMLElement>(selector);
      const id = kind === "panel" ? item?.dataset.panelCard : item?.dataset.sectionId;
      if (id !== undefined) start(event, id, node.closest<HTMLElement>(".run-section-toggle") ?? handle);
    },
    onPointerMove(event) {
      if (active.current?.pointer === event.pointerId) active.current.move(event.clientX, event.clientY);
    },
    onPointerUp(event) {
      const drag = active.current;
      if (drag?.pointer !== event.pointerId) return;
      const target = drag.move(event.clientX, event.clientY);
      finish(target !== undefined);
      if (target !== undefined) onMove(drag.id, target);
    },
    onPointerCancel(event) {
      if (active.current?.pointer === event.pointerId) stop();
    },
    onLostPointerCapture(event) {
      if (active.current?.pointer === event.pointerId) stop();
    },
    onClickCapture(event) {
      if (suppressClick.current && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
  return { start, scope };
}
