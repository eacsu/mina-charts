import { elkInput, unpackLayout, runElk } from "./elk-layout.js";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { Button, SearchInput } from "@eacsu/mina-ui";
import { chartPalette } from "./charts/appearance.js";
import { downloadFile } from "./charts/export.js";
import { Notice, useValue } from "./workbench.js";
import { GraphViewport } from "./viewport.js";
import { reachable } from "./reach.js";
import {
  analyzeGraph,
  type GraphNode,
  type GraphEdge,
  type Point,
  type Box,
  type Direction,
  type Layout,
} from "./graph-layout.js";
import { layoutInWorker } from "./graph-worker-client.js";
export { GraphViewport } from "./viewport.js";
export {
  analyzeGraph,
  type GraphNode,
  type GraphEdge,
  type Point,
  type Box,
  type Direction,
  type Layout,
} from "./graph-layout.js";
export interface GraphProps<T = unknown> {
  nodes: readonly GraphNode<T>[];
  edges: readonly GraphEdge[];
  direction?: Direction;
  height?: CSSProperties["height"];
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  onSelect?: (node: GraphNode<T>) => void;
  renderNode?: (node: GraphNode<T>) => ReactNode;
  renderDetails?: (node: GraphNode<T>) => ReactNode;
  onNodeMove?: (id: string, point: Point) => void;
  draggable?: boolean;
  collapsedGroups?: string[];
  onCollapsedChange?: (groups: string[]) => void;
  createLayoutWorker?: () => Worker;
  layout?: (
    nodes: GraphNode<T>[],
    edges: GraphEdge[],
    direction: Direction,
    signal: AbortSignal,
  ) => Promise<Layout> | Layout;
  onSearch?: (query: string) => string | undefined;
  focusId?: string;
}
function route(a: Box, b: Box, direction: Direction) {
  const lr = direction === "LR",
    sign = (lr ? b.x - a.x : b.y - a.y) >= 0 ? 1 : -1;
  const start = {
    x: a.x + a.width * (lr ? (1 + sign) / 2 : 0.5),
    y: a.y + a.height * (lr ? 0.5 : (1 + sign) / 2),
  };
  const end = {
    x: b.x + b.width * (lr ? (1 - sign) / 2 : 0.5),
    y: b.y + b.height * (lr ? 0.5 : (1 - sign) / 2),
  };
  const x = (start.x + end.x) / 2,
    y = (start.y + end.y) / 2;
  return {
    points: [
      start,
      lr ? { x, y: start.y } : { x: start.x, y },
      lr ? { x, y: end.y } : { x: end.x, y },
      end,
    ],
    label: { x, y },
  };
}
function project<T>(
  nodes: readonly GraphNode<T>[],
  edges: readonly GraphEdge[],
  collapsed: string[],
) {
  const hidden = new Set(collapsed),
    reps = new Map<string, string>(),
    groups = new Map<string, string>();
  const list: GraphNode<T>[] = [];
  for (const n of nodes) {
    if (n.group && hidden.has(n.group)) {
      const id = "__group__" + n.group;
      if (!groups.has(id)) {
        groups.set(id, n.group);
        list.push({ id, label: "＋ " + n.group });
      }
      reps.set(n.id, id);
    } else list.push(n);
  }
  const wires = edges.flatMap((e) => {
    const source = reps.get(e.source) ?? e.source,
      target = reps.get(e.target) ?? e.target;
    return source === target && reps.has(e.source)
      ? []
      : [{ ...e, source, target }];
  });
  return { ...analyzeGraph(list, wires), groups };
}
function measure<T>(nodes: GraphNode<T>[]) {
  const ctx = document.createElement("canvas").getContext("2d");
  if (ctx) ctx.font = "13px system-ui";
  return nodes.map((n) => ({
    ...n,
    width:
      n.width ??
      Math.max(
        134,
        Math.min(252, Math.ceil(ctx?.measureText(n.label).width ?? 140) + 48),
      ),
    height:
      n.height ??
      (n.kind === "decision"
        ? 80
        : n.progress != null
          ? 76
          : n.status || n.description || n.duration != null
            ? 64
            : 46),
  }));
}
function serialize(
  host: HTMLElement,
  nodes: GraphNode[],
  boxes: Map<string, Box>,
  wires: { points: Point[]; text?: string; label?: Point }[],
  groups: Map<string, Box>,
  width: number,
  height: number,
) {
  const palette = chartPalette(host);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", [0, 0, width, height].join(" "));
  function add(
    tag: string,
    attrs: Record<string, string | number>,
    text?: string,
  ) {
    const item = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) item.setAttribute(k, String(v));
    if (text) item.textContent = text;
    svg.append(item);
    return item;
  }
  const label = (p: Point, text: string) =>
    add(
      "text",
      {
        ...p,
        "font-family": "sans-serif",
        "font-size": 13,
        fill: palette.text,
      },
      text,
    );
  add("rect", { width, height, fill: palette.background });
  for (const [g, b] of groups) {
    add("rect", { ...b, fill: "none", stroke: palette.border, rx: 6 });
    label({ x: b.x + 8, y: b.y + 20 }, g);
  }
  const marker = add("marker", {
    id: "arrow",
    orient: "auto",
    markerWidth: 8,
    markerHeight: 8,
    refX: 7,
    refY: 4,
  });
  marker.append(add("path", { d: "M0 0L8 4L0 8Z", fill: palette.muted }));
  for (const w of wires) {
    add("polyline", {
      points: w.points.map((p) => p.x + "," + p.y).join(" "),
      fill: "none",
      stroke: palette.muted,
      "marker-end": "url(#arrow)",
    });
    if (w.text && w.label) label(w.label, w.text);
  }
  for (const n of nodes) {
    const b = boxes.get(n.id);
    if (!b) continue;
    const attrs = { fill: palette.background, stroke: palette.accent };
    if (n.kind === "decision") {
      const { x, y, width: w, height: h } = b;
      add("polygon", {
        ...attrs,
        points: [
          x + w / 2,
          y,
          x + w,
          y + h / 2,
          x + w / 2,
          y + h,
          x,
          y + h / 2,
        ].join(" "),
      });
      add(
        "text",
        {
          x: x + w / 2,
          y: y + h / 2 + 5,
          "text-anchor": "middle",
          fill: palette.text,
          "font-size": 13,
        },
        n.label,
      );
      continue;
    }
    add("rect", {
      ...b,
      ...attrs,
      rx: n.kind === "start" || n.kind === "end" ? b.height / 2 : 6,
    });
    label({ x: b.x + 10, y: b.y + 22 }, n.label);
    if (n.status) label({ x: b.x + 10, y: b.y + 42 }, n.status);
  }
  downloadFile(
    new Blob([new XMLSerializer().serializeToString(svg)], {
      type: "image/svg+xml",
    }),
    "graph.svg",
  );
}
export function Flowchart<T>(props: GraphProps<T>) {
  return <Diagram {...props} />;
}
export function DagGraph<T>(props: GraphProps<T>) {
  return <Diagram {...props} dag />;
}

function Diagram<T>({
  nodes,
  edges,
  direction = "LR",
  dag,
  height,
  selectedIds,
  onSelectionChange,
  onSelect,
  renderNode,
  renderDetails,
  draggable = true,
  onNodeMove,
  collapsedGroups,
  onCollapsedChange,
  layout,
  createLayoutWorker,
  onSearch,
  focusId,
}: GraphProps<T> & { dag?: boolean }) {
  const [selected, pick] = useValue(selectedIds, [], onSelectionChange);
  const [folded, fold] = useValue(collapsedGroups, [], onCollapsedChange);
  const [query, setQuery] = useState(""),
    [focus, setFocus] = useState(""),
    [message, setMessage] = useState("");
  const graph = useMemo(
    () => project(nodes, edges, folded),
    [nodes, edges, folded],
  );
  const list = useMemo(() => [...graph.byId.values()], [graph]);
  const [geometry, setGeometry] = useState<Layout>(),
    [problem, setProblem] = useState(""),
    [busy, setBusy] = useState(false);
  const [manual, move] = useState(new Map<string, Point>());
  const drag = useRef<{ id: string; start: Point; box: Box; point?: Point }>(
    undefined,
  );
  const ignore = useRef(false);
  const marker = "arrow" + useId().replace(/:/g, "");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!list.length) {
      setGeometry(undefined);
      setBusy(false);
      return;
    }
    const req = new AbortController();
    setBusy(true);
    setProblem("");
    async function place() {
      const measured = measure(list);
      if (layout) return layout(measured, graph.edges, direction, req.signal);
      if (measured.every((n) => n.position))
        return {
          boxes: new Map(
            measured.map((n) => [
              n.id,
              { ...n.position!, width: n.width, height: n.height },
            ]),
          ),
          routes: new Map(),
          groups: new Map(),
        };
      const input = elkInput(measured, graph.edges, direction);
      const result =
        createLayoutWorker && measured.length > 60
          ? await layoutInWorker(input, req.signal, createLayoutWorker)
          : await runElk(input);
      return unpackLayout(result, measured);
    }
    place().then(
      (g) => {
        if (!req.signal.aborted) {
          setGeometry(g);
          setBusy(false);
          move(new Map());
        }
      },
      (err) => {
        if (!req.signal.aborted) {
          setProblem(String(err));
          setBusy(false);
        }
      },
    );
    return () => req.abort();
  }, [list, graph, direction, layout, attempt, createLayoutWorker]);
  const boxes = useMemo(() => {
    const result = new Map<string, Box>();
    geometry?.boxes.forEach((b, id) =>
      result.set(id, {
        ...b,
        ...graph.byId.get(id)?.position,
        ...manual.get(id),
      }),
    );
    return result;
  }, [geometry, graph, manual]);
  const wires = useMemo(
    () =>
      graph.edges.flatMap((e, i) => {
        const a = boxes.get(e.source),
          b = boxes.get(e.target);
        if (!a || !b) return [];
        const original =
          !manual.has(e.source) &&
          !manual.has(e.target) &&
          !graph.byId.get(e.source)?.position &&
          !graph.byId.get(e.target)?.position
            ? geometry?.routes.get("e" + i)
            : undefined;
        return [
          {
            ...(original ?? route(a, b, direction)),
            text: e.label,
            source: e.source,
            target: e.target,
          },
        ];
      }),
    [graph, geometry, manual, boxes, direction],
  );
  const active = selected.at(-1) ?? "",
    node = graph.byId.get(active);
  const trail = useMemo(
    () =>
      new Set(
        selected.flatMap((id) => [
          ...reachable(id, graph.parents),
          ...reachable(id, graph.children),
        ]),
      ),
    [selected, graph],
  );
  function toggle(group: string) {
    fold(
      folded.includes(group)
        ? folded.filter((k) => k !== group)
        : [...folded, group],
    );
    setFocus("");
  }
  function select(n: GraphNode<T>, multi = false) {
    if (graph.groups.has(n.id)) {
      toggle(graph.groups.get(n.id)!);
      return;
    }
    const ids = multi
      ? selected.includes(n.id)
        ? selected.filter((k) => k !== n.id)
        : [...selected, n.id]
      : [n.id];
    pick(ids);
    onSelect?.(n);
  }
  function search() {
    const q = query.trim().toLowerCase();
    if (!q) {
      setFocus("");
      setMessage("");
      return;
    }
    const match =
      nodes.find((n) => n.id === query) ||
      nodes.find(
        (n) =>
          n.label.toLowerCase().includes(q) || n.id.toLowerCase().includes(q),
      );
    const id = match?.id ?? onSearch?.(query);
    setMessage(id ? "" : "没有匹配节点");
    if (!id) return;
    if (match?.group && folded.includes(match.group)) toggle(match.group);
    setFocus(id);
    pick([id]);
    if (match) onSelect?.(match);
  }
  const diagnostics =
    graph.errors[0] ||
    (dag && graph.cyclic ? "存在循环依赖，无法确定拓扑顺序" : "");
  let width = 1,
    high = 1;
  for (const b of [...boxes.values(), ...(geometry?.groups.values() ?? [])]) {
    width = Math.max(width, b.x + b.width + 12);
    high = Math.max(high, b.y + b.height + 12);
  }
  for (const w of wires)
    for (const p of w.points) {
      width = Math.max(width, p.x + 12);
      high = Math.max(high, p.y + 12);
    }
  if (!list.length) return <Notice message="暂无节点" />;
  if (problem)
    return <Notice error message={problem} retry={() => retry(attempt + 1)} />;
  if (!geometry) return <Notice message="正在计算布局…" />;
  return (
    <section className="mc-work run-graph-diagram">
      <GraphViewport
        width={width}
        height={high}
        viewHeight={height}
        initialFocus={
          list.length > 20 ? boxes.values().next().value : undefined
        }
        focus={geometry.boxes.get(focusId ?? focus)}
        resetKey={geometry}
        tools={
          <>
            <SearchInput
              aria-label="搜索节点"
              placeholder="搜索节点"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") search();
              }}
            />
            <Button variant="ghost" onClick={search}>
              定位
            </Button>
            {manual.size > 0 && (
              <Button variant="ghost" onClick={() => move(new Map())}>
                恢复布局
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={(event) =>
                serialize(
                  event.currentTarget,
                  list,
                  boxes,
                  wires,
                  geometry.groups,
                  width,
                  high,
                )
              }
            >
              导出 SVG
            </Button>
            <span role="status">
              {busy
                ? "布局中…"
                : message ||
                  diagnostics ||
                  list.length + " 节点 · " + wires.length + " 连接"}
            </span>
          </>
        }
      >
        {(visible, scale) => {
          const near = (b: Box) =>
            b.x + b.width >= visible.x - 50 &&
            b.x <= visible.x + visible.width + 50 &&
            b.y + b.height >= visible.y - 50 &&
            b.y <= visible.y + visible.height + 50;
          return (
            <>
              {[...geometry.groups].map(([key, b]) => (
                <div
                  className="mc-graph-group"
                  style={{
                    left: b.x,
                    top: b.y,
                    width: b.width,
                    height: b.height,
                  }}
                  key={key}
                >
                  <Button variant="ghost" onClick={() => toggle(key)}>
                    − {key}
                  </Button>
                </div>
              ))}
              <svg
                width={width}
                height={high}
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  overflow: "visible",
                }}
              >
                <defs>
                  {[false, true].map((on) => (
                    <marker
                      id={marker + on}
                      key={String(on)}
                      viewBox="0 0 8 8"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto"
                      refX={8}
                      refY={4}
                    >
                      <path
                        d="M0 0L8 4L0 8Z"
                        fill={on ? "var(--mc-focus)" : "var(--mc-muted)"}
                      />
                    </marker>
                  ))}
                </defs>
                {wires.map((edge, i) => {
                  const { points, text, label } = edge;
                  if (
                    !points.some((p) => near({ ...p, width: 0, height: 0 })) &&
                    (points.every((p) => p.x < visible.x) ||
                      points.every((p) => p.y < visible.y) ||
                      points.every((p) => p.x > visible.x + visible.width) ||
                      points.every((p) => p.y > visible.y + visible.height))
                  )
                    return null;
                  const lit = trail.has(edge.source) && trail.has(edge.target);
                  return (
                    <g key={i}>
                      <polyline
                        points={points.map((p) => p.x + "," + p.y).join(" ")}
                        stroke={lit ? "var(--mc-focus)" : "var(--mc-muted)"}
                        opacity={lit ? 1 : 0.68}
                        strokeWidth={lit ? 2 : 1.4}
                        markerEnd={"url(#" + marker + lit + ")"}
                        fill="none"
                        strokeLinejoin="round"
                      />
                      {text && label && (
                        <text
                          x={label.x}
                          y={label.y}
                          textAnchor="middle"
                          paintOrder="stroke"
                          stroke="var(--mc-paper)"
                          strokeWidth="5"
                          fill="var(--mc-ink)"
                          fontSize="12"
                        >
                          {text}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
              {list.map((n) => {
                const b = boxes.get(n.id);
                if (!b || (!near(b) && drag.current?.id !== n.id)) return null;
                const failed = /失败|failed|error/i.test(n.status ?? "");
                return (
                  <div
                    key={n.id}
                    role="button"
                    aria-label={"查阅 " + n.label}
                    title={[n.label, n.description, n.status]
                      .filter(Boolean)
                      .join(" · ")}
                    tabIndex={0}
                    className="mc-graph-node"
                    data-kind={n.kind}
                    data-error={failed}
                    data-lit={trail.has(n.id)}
                    aria-pressed={selected.includes(n.id)}
                    style={{
                      left: b.x,
                      top: b.y,
                      width: b.width,
                      height: b.height,
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.target === e.currentTarget &&
                        (e.key === "Enter" || e.key === " ")
                      ) {
                        e.preventDefault();
                        select(n, e.shiftKey);
                      }
                    }}
                    onClick={(e) => {
                      if (!ignore.current)
                        select(n, e.shiftKey || e.ctrlKey || e.metaKey);
                    }}
                    onPointerDown={(e) => {
                      ignore.current = false;
                      if (
                        !draggable ||
                        e.button !== 0 ||
                        !e.isPrimary ||
                        (e.target as Element).closest("button,input,a")
                      )
                        return;
                      drag.current = {
                        id: n.id,
                        start: { x: e.clientX, y: e.clientY },
                        box: b,
                      };
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      const d = drag.current;
                      if (
                        d?.id !== n.id ||
                        !e.currentTarget.hasPointerCapture(e.pointerId)
                      )
                        return;
                      const dx = e.clientX - d.start.x,
                        dy = e.clientY - d.start.y;
                      if (!d.point && Math.hypot(dx, dy) < 4) return;
                      ignore.current = true;
                      const p = (d.point = {
                        x: Math.max(0, d.box.x + dx / scale),
                        y: Math.max(0, d.box.y + dy / scale),
                      });
                      move((prev) => new Map(prev).set(n.id, p));
                    }}
                    onPointerUp={() => {
                      if (drag.current?.point)
                        onNodeMove?.(n.id, drag.current.point);
                    }}
                    onLostPointerCapture={() => (drag.current = undefined)}
                  >
                    {renderNode && !graph.groups.has(n.id) ? (
                      renderNode(n)
                    ) : (
                      <>
                        <strong className="mc-cut">
                          {n.icon} {n.label}
                        </strong>
                        {(n.status || n.description || n.duration != null) && (
                          <small className="mc-cut">
                            {failed ? "! " : ""}
                            {[
                              n.status,
                              n.description,
                              n.duration != null ? n.duration + " ms" : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        )}
                        {n.progress != null && (
                          <progress value={n.progress} max={1} />
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </>
          );
        }}
      </GraphViewport>
      {node && (
        <div className="mc-graph-info">
          {renderDetails ? (
            renderDetails(node)
          ) : (
            <>
              <strong>{node.label}</strong>　
              {[node.status, node.description].filter(Boolean).join(" · ")}
              　上游{" "}
              {graph.parents
                .get(active)
                ?.map((id) => graph.byId.get(id)?.label)
                .join("、") || "—"}
              　下游{" "}
              {graph.children
                .get(active)
                ?.map((id) => graph.byId.get(id)?.label)
                .join("、") || "—"}
            </>
          )}
        </div>
      )}
    </section>
  );
}
