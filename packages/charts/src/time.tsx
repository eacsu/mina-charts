import {
  useState,
  useMemo,
  useRef,
  useEffect,
  useId,
  type ReactNode,
  type CSSProperties,
} from "react";
import { Button } from "@eacsu/mina-ui";
import {
  SplitHandle,
  Notice,
  useValue,
  useFrame,
  windowRows,
} from "./workbench.js";
import { paletteStroke } from "./charts/colors.js";
import {
  criticalPath,
  timeScale,
  validRange,
  arrangeIntervals,
  timeTicksFor,
  durationText,
  type TimeMode,
  type TimeTrack,
  type TimelineItem,
  type TimeViewport,
  type GanttTask,
} from "./time-scale.js";
export * from "./time-scale.js";

export interface TimeViewProps {
  mode?: TimeMode;
  viewport?: TimeViewport;
  defaultViewport?: TimeViewport;
  onViewportChange?: (v: TimeViewport) => void;
  selectedId?: string;
  onSelect?: (id: string) => void;
  height?: CSSProperties["height"];
  markers?: readonly { time: number; label: string }[];
  now?: boolean | number;
  onRangeSelect?: (range: TimeViewport) => void;
  collapsedIds?: string[];
  onCollapse?: (ids: string[]) => void;
  renderTrack?: (track: TimeTrack) => ReactNode;
}
export interface TimelineProps<T = unknown> extends TimeViewProps {
  tracks?: readonly TimeTrack[];
  items: readonly TimelineItem<T>[];
  renderItem?: (item: TimelineItem<T>) => ReactNode;
  renderDetails?: (item: TimelineItem<T>) => ReactNode;
}
export function Timeline<T>({
  items,
  tracks,
  renderItem,
  renderDetails,
  ...props
}: TimelineProps<T>) {
  return (
    <TimeGrid
      {...props}
      tracks={tracks}
      items={items}
      renderItem={renderItem}
      renderDetails={renderDetails}
    />
  );
}
type RowItem = GanttTask & { trackId: string };
interface GridProps<I extends RowItem> extends TimeViewProps {
  items: readonly I[];
  tracks?: readonly TimeTrack[];
  renderItem?: (item: I) => ReactNode;
  renderDetails?: (item: I) => ReactNode;
  title?: string;
  critical?: Set<string>;
  showLinks?: boolean;
  actions?: ReactNode;
}

function buildRows<I extends RowItem>(
  tracks: readonly TimeTrack[] | undefined,
  items: readonly I[],
  collapsed: string[],
) {
  const byId = new Map(tracks?.map((t) => [t.id, t])),
    buckets = new Map<string, I[]>(),
    ids = new Set<string>();
  const children = new Map<string, TimeTrack[]>(),
    hidden = new Set(collapsed);
  let min = Infinity,
    max = -Infinity,
    invalid = 0;
  for (const item of items) {
    const end = item.end ?? item.start;
    if (
      !item.id ||
      !item.trackId ||
      ids.has(item.id) ||
      !Number.isFinite(item.start) ||
      !Number.isFinite(end) ||
      (item.planned && !validRange(item.planned)) ||
      end < item.start
    ) {
      invalid++;
      continue;
    }
    ids.add(item.id);
    min = Math.min(min, item.start, item.planned?.start ?? Infinity);
    max = Math.max(max, end, item.planned?.end ?? -Infinity);
    if (!byId.has(item.trackId))
      byId.set(item.trackId, { id: item.trackId, label: item.trackId });
    const list = buckets.get(item.trackId) ?? [];
    list.push(item);
    buckets.set(item.trackId, list);
  }
  for (const track of byId.values()) {
    const parent =
      track.parentId && byId.has(track.parentId) ? track.parentId : "";
    const list = children.get(parent) ?? [];
    list.push(track);
    children.set(parent, list);
  }
  const visited = new Set<string>();
  const offsets = [0],
    rows: {
      track: TimeTrack;
      depth: number;
      group: boolean;
      entries: { item: I; lane: number }[];
      height: number;
    }[] = [];
  const positions = new Map<string, { item: I; y: number }>();
  function walk(root: TimeTrack) {
    const stack = [{ track: root, depth: 0, show: true }];
    while (stack.length) {
      const { track, depth, show } = stack.pop()!;
      if (visited.has(track.id)) continue;
      visited.add(track.id);
      const nested = children.get(track.id) ?? [];
      if (show) {
        const { entries, count } = arrangeIntervals(
          buckets.get(track.id) ?? [],
        );
        const top = offsets.at(-1)!,
          height = Math.max(40, count * 32 + 8);
        for (const { item, lane } of entries)
          positions.set(item.id, { item, y: top + 20 + lane * 32 });
        rows.push({ track, entries, depth, group: !!nested.length, height });
        offsets.push(top + height);
      }
      for (let i = nested.length - 1; i >= 0; i--)
        stack.push({
          track: nested[i],
          depth: depth + 1,
          show: show && !hidden.has(track.id),
        });
    }
  }
  for (const t of children.get("") ?? []) walk(t);
  for (const t of byId.values())
    if (!visited.has(t.id)) {
      invalid++;
      walk(t);
    }
  const span = Math.max(10, max - min);
  return {
    positions,
    rows,
    offsets,
    invalid,
    range: ids.size
      ? {
          start: min - span * 0.035,
          end: Math.max(max, min + 1) + span * 0.055,
        }
      : { start: 0, end: 1000 },
  };
}

function TimeGrid<I extends RowItem>(props: GridProps<I>) {
  if (!props.items.length && !props.tracks?.length)
    return <Notice message="暂无时间数据" />;
  return <TimeGridBody {...props} />;
}
function TimeGridBody<I extends RowItem>({
  items,
  tracks,
  viewport,
  defaultViewport,
  onViewportChange,
  selectedId,
  onSelect,
  mode = "relative",
  markers,
  now,
  onRangeSelect,
  collapsedIds,
  onCollapse,
  renderTrack,
  renderItem,
  renderDetails,
  height = 375,
  title = "轨道",
  critical,
  showLinks,
  actions,
}: GridProps<I>) {
  const [collapsed, fold] = useValue(collapsedIds, [], onCollapse);
  const { positions, rows, offsets, invalid, range } = useMemo(
    () => buildRows(tracks, items, collapsed),
    [tracks, items, collapsed],
  );
  const [custom, change] = useValue<TimeViewport | undefined>(
    viewport,
    defaultViewport,
    (v) => {
      if (v) onViewportChange?.(v);
    },
  );
  const view = custom && validRange(custom) ? custom : range;
  const span = view.end - view.start;
  const [id, select] = useValue(selectedId, "", onSelect);
  const [ratio, resize] = useState(24),
    [brush, setBrush] = useState(false),
    [clock, setClock] = useState(() => Date.now());
  const [region, setRegion] = useState<TimeViewport>();
  const host = useRef<HTMLDivElement>(null),
    frame = useFrame(host);
  const narrow = frame.width < 540;
  const left = Math.round(
    Math.max(
      92,
      Math.min(
        (frame.width || 800) * 0.58,
        ((frame.width || 800) * ratio) / 100,
      ),
    ),
  );
  const width = Math.max(1, (frame.width || 800) - left);
  const { time, x } = timeScale(view, width);
  const ticks = useMemo(
    () => timeTicksFor({ start: view.start, end: view.end }, width, mode),
    [view.start, view.end, width, mode],
  );
  const arrow = "dep" + useId().replace(/:/g, "");
  const { first, end } = windowRows(offsets, frame.top, frame.height || 380);
  const [hover, setHover] = useState<string>();
  const selected = positions.get(id)?.item;
  const drag = useRef<{
    start: number;
    view: TimeViewport;
    selection: boolean;
  }>(undefined);
  function zoom(factor: number, pivot = (view.start + view.end) / 2) {
    const next = Math.max(
      1,
      Math.min((range.end - range.start) * 2, span * factor),
    );
    const start = pivot - ((pivot - view.start) * next) / span;
    change({ start, end: start + next });
  }
  function pan(factor: number) {
    change({
      start: view.start + factor * span,
      end: view.end + factor * span,
    });
  }
  function locate(item: I) {
    const center = (item.start + (item.end ?? item.start)) / 2;
    change({ start: center - span / 2, end: center + span / 2 });
    const pos = positions.get(item.id);
    if (pos && host.current)
      host.current.scrollTop = Math.max(0, pos.y - frame.height / 2 + 24);
  }
  useEffect(() => {
    if (now !== true) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [now]);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    function wheel(e: WheelEvent) {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        e.preventDefault();
        pan((e.deltaX || e.deltaY) / width);
      }
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [width, span, view.start, view.end, onViewportChange]);
  const lines = useMemo(
    () =>
      showLinks
        ? [...positions.values()].flatMap((to) =>
            (to.item.dependsOn ?? []).flatMap((id) => {
              const from = positions.get(id);
              return from ? [{ from, to }] : [];
            }),
          )
        : [],
    [positions, showLinks],
  );
  const marks = [...(markers ?? [])];
  if (now === true || typeof now === "number")
    marks.push({ time: now === true ? clock : now, label: "现在" });
  function format(t: number) {
    return mode === "relative"
      ? durationText(t)
      : new Date(t).toLocaleString("zh-CN", {
          timeZone: mode === "utc" ? "UTC" : undefined,
        });
  }
  const hint = hover ? positions.get(hover)?.item : selected;

  return (
    <section className="mc-work mc-time">
      <div className="mc-tools">
        {actions}
        <Button
          variant="ghost"
          aria-label="向前平移"
          onClick={() => pan(-0.25)}
        >
          ←
        </Button>
        <Button variant="ghost" aria-label="向后平移" onClick={() => pan(0.25)}>
          →
        </Button>
        <Button
          variant="ghost"
          selected={brush}
          onClick={() => setBrush(!brush)}
        >
          框选范围
        </Button>
        {selected && (
          <Button variant="ghost" onClick={() => locate(selected)}>
            定位任务
          </Button>
        )}
        <span className="mc-spacer">
          {invalid > 0 ? "无效记录 " + invalid : durationText(span)}
        </span>
        <Button variant="ghost" aria-label="缩小时间轴" onClick={() => zoom(2)}>
          −
        </Button>
        <Button
          variant="ghost"
          aria-label="放大时间轴"
          onClick={() => zoom(0.5)}
        >
          ＋
        </Button>
        <Button variant="ghost" onClick={() => change(range)}>
          适应全部
        </Button>
      </div>
      <div
        ref={host}
        className="mc-time-body"
        role="region"
        aria-label="时间视口"
        tabIndex={0}
        style={{ height }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "ArrowLeft") pan(-0.2);
          else if (e.key === "ArrowRight") pan(0.2);
          else if (e.key === "Home") change(range);
          else return;
          e.preventDefault();
        }}
      >
        <div className="mc-axis">
          <span style={{ width: left }}>{title}</span>
          <div style={{ width }}>
            {ticks.map(({ t, text, top }, i) => (
              <span key={t} style={{ left: x(t) }}>
                {(i === 0 || top !== ticks[i - 1].top) && <small>{top}</small>}
                {text}
              </span>
            ))}
            {marks.map(
              (m, i) =>
                x(m.time) >= 0 &&
                x(m.time) < width && (
                  <strong key={i} style={{ left: x(m.time) }}>
                    {m.label}
                  </strong>
                ),
            )}
          </div>
        </div>
        <div style={{ height: offsets.at(-1), position: "relative" }}>
          <div
            className="mc-track-area"
            style={{ left, cursor: brush ? "crosshair" : "grab" }}
            onPointerDown={(e) => {
              if (
                e.button !== 0 ||
                !e.isPrimary ||
                (e.target as Element).closest("button")
              )
                return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = {
                start: e.clientX,
                view,
                selection: e.shiftKey || brush,
              };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const delta =
                ((e.clientX - d.start) * (d.view.end - d.view.start)) / width;
              if (d.selection) {
                const a = time(
                  d.start - e.currentTarget.getBoundingClientRect().left,
                );
                setRegion({
                  start: Math.min(a, a + delta),
                  end: Math.max(a, a + delta),
                });
              } else
                change({
                  start: d.view.start - delta,
                  end: d.view.end - delta,
                });
            }}
            onPointerUp={(e) => {
              if (
                drag.current?.selection &&
                region &&
                Math.abs(e.clientX - drag.current.start) > 5 &&
                validRange(region)
              ) {
                onRangeSelect?.(region);
                change(region);
              }
            }}
            onLostPointerCapture={() => {
              drag.current = undefined;
              setRegion(undefined);
            }}
          >
            {ticks.map((t) => (
              <i key={t.t} style={{ left: x(t.t) }} />
            ))}
            {marks.map(
              (m, i) =>
                x(m.time) >= 0 &&
                x(m.time) <= width && (
                  <i
                    className="mc-time-mark"
                    key={i}
                    style={{ left: x(m.time) }}
                  />
                ),
            )}
            {region && (
              <div
                className="mc-brush"
                style={{
                  left: x(region.start),
                  width: x(region.end) - x(region.start),
                }}
              />
            )}
            {rows.slice(first, end).map((row, i) => {
              const top = offsets[first + i];
              return (
                <div
                  key={row.track.id}
                  className="mc-track"
                  style={{ top, height: row.height }}
                >
                  {row.entries.map(({ item, lane }) => {
                    const a = x(item.start),
                      b = x(item.end ?? item.start),
                      y = 8 + 32 * lane;
                    // Also window lanes inside a single highly concurrent track.
                    if (
                      top + y < frame.top - 100 ||
                      top + y > frame.top + (frame.height || 380) + 40
                    )
                      return null;
                    const point =
                      item.milestone ||
                      item.end == null ||
                      item.end === item.start;
                    const color = item.color ?? paletteStroke((first + i) % 5);
                    const plan = item.planned;
                    const name = [
                      item.label ?? item.id,
                      item.status,
                      format(item.start),
                      item.end != null ? format(item.end) : null,
                      item.progress != null
                        ? Math.round(item.progress * 100) + "%"
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    if (
                      (b < 0 && (!plan || x(plan.end) < 0)) ||
                      (a > width && (!plan || x(plan.start) > width))
                    )
                      return null;
                    return (
                      <div key={item.id}>
                        {plan && (
                          <span
                            className="mc-plan"
                            style={{
                              left: x(plan.start),
                              width: x(plan.end) - x(plan.start),
                              top: y + 26,
                            }}
                          />
                        )}
                        {b >= 0 && a <= width && (
                          <button
                            type="button"
                            className="mc-event"
                            aria-pressed={item.id === id}
                            data-point={!!point}
                            data-critical={critical?.has(item.id)}
                            title={name}
                            aria-label={name}
                            style={
                              {
                                left: point ? a - 6 : Math.max(0, a),
                                width: point
                                  ? 12
                                  : Math.max(
                                      4,
                                      Math.min(width, b) - Math.max(0, a),
                                    ),
                                top: y + (point ? 6 : 0),
                                "--mc-series": color,
                              } as CSSProperties
                            }
                            onMouseEnter={() => setHover(item.id)}
                            onMouseLeave={() => setHover(undefined)}
                            onFocus={() => setHover(item.id)}
                            onBlur={() => setHover(undefined)}
                            onClick={() => select(item.id)}
                          >
                            {item.progress != null && (
                              <i
                                style={{
                                  width:
                                    Math.max(
                                      0,
                                      Math.min(100, item.progress * 100),
                                    ) + "%",
                                }}
                              />
                            )}
                            {item.phases?.map((p, j) => (
                              <i
                                key={j}
                                title={p.label}
                                style={{
                                  left: x(p.start) - Math.max(0, a),
                                  width: x(p.end) - x(p.start),
                                  background: p.color ?? paletteStroke(j),
                                }}
                              />
                            ))}
                            {!point && (
                              <span>
                                {renderItem?.(item) ??
                                  [item.label, item.status]
                                    .filter(Boolean)
                                    .join(" · ")}
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
            {showLinks && (
              <svg
                width={width}
                height={frame.height || 380}
                style={{
                  position: "absolute",
                  top: frame.top,
                  pointerEvents: "none",
                  overflow: "hidden",
                }}
              >
                <defs>
                  <marker
                    id={arrow}
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                    refX="5"
                    refY="3"
                  >
                    <path d="M0 0L6 3L0 6Z" fill="var(--mc-muted)" />
                  </marker>
                </defs>
                {lines.map(({ from, to }, i) => {
                  const y1 = from.y - frame.top,
                    y2 = to.y - frame.top;
                  if (Math.min(y1, y2) > frame.height || Math.max(y1, y2) < 0)
                    return null;
                  const a = x(from.item.end ?? from.item.start),
                    b = x(to.item.start);
                  const mid = y1 + (y2 >= y1 ? 16 : -16);
                  return (
                    <path
                      key={i}
                      d={
                        "M" +
                        a +
                        " " +
                        y1 +
                        "h7V" +
                        mid +
                        "H" +
                        (b - 9) +
                        "V" +
                        y2 +
                        "H" +
                        (b - 1)
                      }
                      fill="none"
                      stroke="var(--mc-muted)"
                      markerEnd={"url(#" + arrow + ")"}
                    />
                  );
                })}
              </svg>
            )}
          </div>
          {rows.slice(first, end).map(({ track, group, depth, height }, i) => (
            <div
              className="mc-track-name"
              key={track.id}
              style={{
                top: offsets[first + i],
                height,
                width: left,
                paddingLeft: 6 + Math.min(left / 3, depth * (narrow ? 7 : 16)),
              }}
            >
              {group && (
                <Button
                  variant="ghost"
                  className="mc-small"
                  aria-expanded={!collapsed.includes(track.id)}
                  aria-label={"切换 " + track.label}
                  onClick={() =>
                    fold(
                      collapsed.includes(track.id)
                        ? collapsed.filter((k) => k !== track.id)
                        : [...collapsed, track.id],
                    )
                  }
                >
                  {collapsed.includes(track.id) ? "›" : "⌄"}
                </Button>
              )}
              {renderTrack?.(track) ?? (
                <span className="mc-cut" title={track.label}>
                  {track.label}
                </span>
              )}
              {track.description && !narrow && (
                <small className="mc-cut">{track.description}</small>
              )}
            </div>
          ))}
        </div>
        <div
          style={{
            position: "absolute",
            left,
            top: frame.top,
            height: frame.height,
            zIndex: 4,
          }}
        >
          <SplitHandle
            label="调整任务表宽度"
            value={ratio}
            min={10}
            max={58}
            onChange={resize}
          />
        </div>
      </div>
      <div className="mc-graph-info" role="status">
        {hint ? (
          <>
            {hint.label ?? hint.id} · {format(hint.start)}
            {hint.end != null &&
              " — " +
                format(hint.end) +
                " · " +
                durationText(hint.end - hint.start)}{" "}
            {hint.owner} {hint.status}{" "}
            {hint.progress != null && Math.round(100 * hint.progress) + "%"}
          </>
        ) : (
          format(view.start) + " — " + format(view.end)
        )}
      </div>
      {selected && renderDetails?.(selected)}
    </section>
  );
}

export interface GanttProps<T = unknown> extends TimeViewProps {
  tasks: readonly GanttTask<T>[];
  variant?: "project" | "resource";
  resources?: readonly TimeTrack[];
  showCriticalPath?: boolean;
  showDependencies?: boolean;
  renderItem?: (task: GanttTask<T>) => ReactNode;
  renderDetails?: (task: GanttTask<T>) => ReactNode;
}
export function Gantt<T>({
  tasks,
  variant = "project",
  resources,
  showCriticalPath = false,
  showDependencies = true,
  renderItem,
  renderDetails,
  ...props
}: GanttProps<T>) {
  const project = variant === "project";
  const [highlight, toggle] = useState(showCriticalPath),
    [links, setLinks] = useState(showDependencies);
  useEffect(() => toggle(showCriticalPath), [showCriticalPath]);
  useEffect(() => setLinks(showDependencies), [showDependencies]);
  const info = useMemo(() => {
    const tracks = project
      ? tasks.map((t) => ({
          id: t.id,
          label: t.label ?? t.id,
          parentId: t.parentId,
          description: t.owner,
        }))
      : resources;
    const items = tasks.map((t) => ({
      ...t,
      trackId: project ? t.id : (t.trackId ?? t.id),
      end: t.milestone ? t.start : t.end,
    }));
    const manual = tasks.filter((t) => t.critical).map((t) => t.id);
    const result = criticalPath(items);
    return {
      tracks,
      items,
      critical: new Set(manual.length ? manual : result.ids),
      problem: result.error,
    };
  }, [tasks, project, resources]);
  return (
    <TimeGrid
      {...props}
      mode={props.mode ?? "local"}
      title={project ? "任务 / 负责人" : "计算资源"}
      items={info.items}
      tracks={info.tracks}
      critical={highlight ? info.critical : undefined}
      showLinks={links}
      renderItem={
        renderItem ??
        ((t) =>
          project
            ? [
                t.status,
                t.progress != null
                  ? Math.round(t.progress * 100) + "%"
                  : t.label,
              ]
                .filter(Boolean)
                .join(" · ")
            : [t.label, t.status].filter(Boolean).join(" · "))
      }
      renderDetails={renderDetails}
      actions={
        <>
          {project && (
            <Button
              variant="ghost"
              selected={highlight}
              onClick={() => toggle(!highlight)}
            >
              关键路径
            </Button>
          )}
          <Button
            variant="ghost"
            selected={links}
            onClick={() => setLinks(!links)}
          >
            依赖连线
          </Button>
          {info.problem && <span role="alert">{info.problem}</span>}
        </>
      }
    />
  );
}
