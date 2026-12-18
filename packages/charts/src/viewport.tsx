import { useState, useRef, type ReactNode, type CSSProperties } from "react";
import { Button } from "@eacsu/mina-ui";
import { useFrame } from "./workbench.js";
import type { Box, Point } from "./graph-layout.js";
export type Camera = Point & { scale: number };
export function GraphViewport({
  width,
  height,
  children,
  tools,
  viewHeight = 420,
  focus,
  resetKey,
  initialFocus,
  sceneLabel = "关系图",
}: {
  width: number;
  height: number;
  viewHeight?: CSSProperties["height"];
  tools?: ReactNode;
  focus?: Box;
  resetKey?: unknown;
  initialFocus?: Box;
  sceneLabel?: string;
  children: (visible: Box, scale: number) => ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null),
    frame = useFrame(host);
  const w = frame.width || 800,
    h = frame.height || 400;
  const [manual, setManual] = useState<{
    camera: Camera;
    focus?: Box;
    key: unknown;
  }>();
  const scale = focus
    ? Math.min(1.35, (w - 20) / focus.width, (h - 20) / focus.height)
    : Math.min(
        1,
        (w - 24) / Math.max(1, width),
        (h - 24) / Math.max(1, height),
      );
  // On deep graphs start near the root at reading size. Fit remains explicit.
  const start = !focus && scale < 0.42 ? initialFocus : undefined;
  const k = start ? 0.8 : Math.max(0.00001, scale);
  const center = focus ?? start ?? { x: 0, y: 0, width, height };
  const camera =
    manual && manual.focus === focus && manual.key === resetKey
      ? manual.camera
      : {
          x: w / 2 - (center.x + center.width / 2) * k,
          y: h / 2 - (center.y + center.height / 2) * k,
          scale: k,
        };
  const set = (c: Camera) => setManual({ camera: c, key: resetKey, focus });
  function zoom(ratio: number, x = w / 2, y = h / 2) {
    const scale = Math.min(6, Math.max(Math.min(0.1, k), camera.scale * ratio));
    set({
      scale,
      x: x + ((camera.x - x) * scale) / camera.scale,
      y: y + ((camera.y - y) * scale) / camera.scale,
    });
  }
  function fit() {
    const s = Math.max(
      0.00001,
      Math.min(1, (w - 24) / width, (h - 24) / height),
    );
    set({ scale: s, x: (w - width * s) / 2, y: (h - height * s) / 2 });
  }
  const pointers = useRef(new Map<number, Point>());
  const visible = {
    x: -camera.x / camera.scale,
    y: -camera.y / camera.scale,
    width: w / camera.scale,
    height: h / camera.scale,
  };
  return (
    <div className="mc-work">
      <div className="mc-tools">
        {tools}
        <span className="mc-spacer" />
        <Button variant="ghost" aria-label="缩小" onClick={() => zoom(0.8)}>
          −
        </Button>
        <Button
          variant="ghost"
          aria-label="原始比例"
          onClick={() => zoom(1 / camera.scale)}
        >
          {Math.round(camera.scale * 100)}%
        </Button>
        <Button variant="ghost" aria-label="放大" onClick={() => zoom(1.25)}>
          ＋
        </Button>
        <Button variant="ghost" onClick={fit}>
          适应视口
        </Button>
      </div>
      <div
        role="region"
        aria-label={sceneLabel}
        tabIndex={0}
        ref={host}
        className="mc-plane"
        style={{ height: viewHeight }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "+" || e.key === "=") zoom(1.25);
          else if (e.key === "-") zoom(0.8);
          else if (e.key === "Home") fit();
          else if (e.key.startsWith("Arrow"))
            set({
              ...camera,
              x:
                camera.x +
                (e.key === "ArrowLeft" ? 40 : e.key === "ArrowRight" ? -40 : 0),
              y:
                camera.y +
                (e.key === "ArrowUp" ? 40 : e.key === "ArrowDown" ? -40 : 0),
            });
          else return;
          e.preventDefault();
        }}
        onPointerDownCapture={(e) => {
          // Pin the transform before a node changes the bounds during a drag.
          if ((e.target as Element).closest(".mc-graph-node")) set(camera);
        }}
        onPointerDown={(e) => {
          if (
            e.button !== 0 ||
            (e.target as Element).closest("button,[role=button],input")
          )
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={(e) => {
          const prev = pointers.current.get(e.pointerId);
          if (!prev) return;
          const pair = [...pointers.current].find(
            ([id]) => id !== e.pointerId,
          )?.[1];
          if (pair) {
            const rect = e.currentTarget.getBoundingClientRect();
            zoom(
              Math.hypot(e.clientX - pair.x, e.clientY - pair.y) /
                Math.max(1, Math.hypot(prev.x - pair.x, prev.y - pair.y)),
              (pair.x + e.clientX) / 2 - rect.left,
              (pair.y + e.clientY) / 2 - rect.top,
            );
          } else
            set({
              ...camera,
              x: camera.x + e.clientX - prev.x,
              y: camera.y + e.clientY - prev.y,
            });
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
      >
        <div
          style={{
            transformOrigin: "0 0",
            width,
            height,
            transform:
              "translate(" +
              camera.x +
              "px," +
              camera.y +
              "px) scale(" +
              camera.scale +
              ")",
          }}
        >
          {children(visible, camera.scale)}
        </div>
      </div>
    </div>
  );
}
