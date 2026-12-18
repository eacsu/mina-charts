import {
  useImperativeHandle,
  type Ref,
  useState,
  useRef,
  useMemo,
  type ReactNode,
  type CSSProperties,
} from "react";
import { Button, ContextMenu, SearchInput } from "@eacsu/mina-ui";
import {
  ColumnResizeHandle,
  clampColumnWidth,
  useColumnReorder,
} from "./column-controls.js";
import type { TableColumn, ColumnLayout } from "./column-table.js";
import {
  versionLayout,
  reachable,
  type VersionNode,
} from "./version-layout.js";
import { useFrame, useValue, windowRows, Notice } from "./workbench.js";
import { paletteStroke } from "./charts/colors.js";
export * from "./version-layout.js";
function railColor(lane: number) {
  return "color-mix(in srgb," + paletteStroke(lane) + " 65%,var(--mc-muted))";
}
export interface VersionAction {
  id: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  onSelect: (event: Event) => void;
}
export interface VersionGraphProps<T = unknown> {
  versions: readonly VersionNode<T>[];
  columns?: readonly TableColumn<VersionNode<T>>[];
  layout?: ColumnLayout;
  onLayoutChange?: (v: ColumnLayout) => void;
  selectedId?: string;
  currentId?: string;
  onSelect?: (id: string) => void;
  height?: CSSProperties["height"];
  renderActions?: (v: VersionNode<T>) => ReactNode;
  menuItems?: (v: VersionNode<T>) => VersionAction[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  onLoadMore?: () => void;
  toolbarStart?: ReactNode;
  viewportRef?: Ref<HTMLDivElement>;
  /** Custom title links should not be wrapped in the default button. */
  renderTitle?: (v: VersionNode<T>) => ReactNode;
  /** For narrow history views. Uses document scrolling and native list semantics. */
  renderHistoryRow?: (v: VersionNode<T>) => ReactNode;
  actionWidth?: number;
  actionLabel?: string;
}
export function VersionHistory<T>(props: VersionGraphProps<T>) {
  return <VersionGraph {...props} showGraph={false} />;
}
export function VersionGraph<T>({
  versions,
  selectedId,
  currentId,
  onSelect,
  height = 370,
  columns,
  layout,
  onLayoutChange,
  renderActions,
  menuItems,
  loading,
  error,
  onRetry,
  onLoadMore,
  toolbarStart,
  viewportRef,
  renderTitle,
  renderHistoryRow,
  actionWidth = 84,
  actionLabel = "操作",
  showGraph = true,
}: VersionGraphProps<T> & { showGraph?: boolean }) {
  const graph = useMemo(() => versionLayout(versions), [versions]);
  const { rows } = graph;
  const [id, pick] = useValue(selectedId, "", onSelect);
  const [query, setQuery] = useState(""),
    [hover, setHover] = useState(""),
    [feedback, setFeedback] = useState("");
  const path = useMemo(
    () =>
      hover
        ? new Set([
            ...reachable(hover, graph.links),
            ...reachable(hover, graph.children),
          ])
        : null,
    [hover, graph],
  );
  const view = useRef<HTMLDivElement>(null),
    frame = useFrame(view);
  useImperativeHandle(viewportRef, () => view.current!, []);
  const compact = !showGraph && renderHistoryRow;
  const { first, end } = windowRows(
    useMemo(
      () => Array.from({ length: rows.length + 1 }, (_, i) => i * 36),
      [rows],
    ),
    frame.top,
    frame.height || 360,
  );
  const cols: readonly TableColumn<VersionNode<T>>[] = columns ?? [
    {
      id: "title",
      label: "版本说明",
      width: 362,
      value: (v) => v.title,
      render: (v) => (
        <>
          {v.id === currentId && <b>当前</b>}
          {[...(v.branches ?? []), ...(v.tags ?? []), v.special]
            .filter(Boolean)
            .map((t, i) => (
              <b key={i}>{t}</b>
            ))}
          {v.title}
        </>
      ),
    },
    { id: "author", label: "作者", width: 112, value: (v) => v.author ?? "—" },
    {
      id: "time",
      label: "时间",
      width: 166,
      value: (v) =>
        v.timestamp == null ? "—" : new Date(v.timestamp).toLocaleString(),
    },
    {
      id: "id",
      label: "标识",
      width: 116,
      value: (v) => v.id,
      render: (v) => <code>{v.id.slice(0, 9)}</code>,
    },
  ];
  const [state, update] = useValue<ColumnLayout>(
    layout,
    { widths: {}, order: [], sort: [] },
    onLayoutChange,
  );
  const byId = new Map(cols.map((c) => [c.id, c]));
  const sorted = [...new Set([...state.order, ...byId.keys()])]
    .flatMap((k) => byId.get(k) ?? [])
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  const drag = useColumnReorder(
    sorted.map((c) => c.id),
    (a, b) => !byId.get(a)?.pinned && !byId.get(b)?.pinned,
    (order) => update({ ...state, order }),
  );
  const railWidth = showGraph ? Math.max(72, graph.width * 17 + 24) : 0;
  let total = railWidth;
  const fields = sorted.map((c) => {
    const width = clampColumnWidth(state.widths[c.id] ?? c.width ?? 150);
    const left = total;
    total += width;
    return {
      c,
      width,
      style: c.pinned
        ? { left, position: "sticky" as const, zIndex: 2 }
        : undefined,
    };
  });
  function locate(i: number) {
    const row = rows[i];
    if (!row || !view.current) return;
    if (compact)
      view.current
        .querySelectorAll("[data-version]")
        [i]?.scrollIntoView({ block: "nearest" });
    else view.current.scrollTop = Math.max(0, i * 36 - frame.height / 2 + 36);
    pick(row.node.id);
    view.current.focus({ preventScroll: true });
  }
  function search() {
    const q = query.trim().toLowerCase();
    const hits = rows.flatMap(({ node: v }, i) =>
      [v.id, v.title, v.author, ...(v.branches ?? []), ...(v.tags ?? [])].some(
        (s) => s?.toLowerCase().includes(q),
      )
        ? [i]
        : [],
    );
    if (!hits.length) {
      setFeedback("没有匹配的版本");
      return;
    }
    setFeedback("");
    locate(
      hits.find((i) => i > rows.findIndex((r) => r.node.id === id)) ?? hits[0],
    );
  }
  async function copy(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      setFeedback("已复制");
    } catch {
      // A LAN origin over HTTP may not offer the async Clipboard API.
      const previous = document.activeElement;
      const input = document.createElement("textarea");
      input.value = key;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      try {
        input.select();
        setFeedback(document.execCommand("copy") ? "已复制" : key);
      } catch {
        setFeedback(key);
      } finally {
        input.remove();
        if (previous instanceof HTMLElement)
          previous.focus({ preventScroll: true });
      }
    }
  }
  return (
    <section
      className="mc-work mc-history"
      style={{ height: compact ? "auto" : height }}
      data-compact={!!compact}
    >
      <div className="mc-tools">
        {toolbarStart}
        <SearchInput
          placeholder="搜索版本、分支或作者"
          aria-label="搜索版本"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") search();
          }}
        />
        <Button variant="ghost" onClick={search}>
          定位
        </Button>
        {currentId && (
          <Button
            variant="ghost"
            onClick={() => {
              const i = rows.findIndex((r) => r.node.id === currentId);
              if (i < 0) setFeedback("当前版本尚未加载");
              else locate(i);
            }}
          >
            当前版本
          </Button>
        )}
        <span role="status" className="mc-cut">
          {feedback ||
            graph.errors[0] ||
            (loading ? "加载中…" : rows.length + " 个版本")}
        </span>
        {onLoadMore && (
          <Button className="mc-spacer" disabled={loading} onClick={onLoadMore}>
            加载更多
          </Button>
        )}
      </div>
      {error && <Notice error message={error} retry={onRetry} />}
      {!rows.length && !loading && !error && <Notice message="暂无版本" />}
      <div
        ref={view}
        className="mc-history-scroll"
        data-wide={railWidth > frame.width / 2}
        tabIndex={0}
        role="region"
        aria-label="版本历史"
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          const n = rows.findIndex((r) => r.node.id === id);
          const to = (
            {
              ArrowDown: Math.min(n + 1, rows.length - 1),
              ArrowUp: Math.max(n - 1, 0),
              Home: 0,
              End: rows.length - 1,
            } as Record<string, number>
          )[e.key];
          if (typeof to === "number") {
            e.preventDefault();
            locate(to);
          }
        }}
      >
        {compact ? (
          <ul className="mc-history-list">
            {rows.map(({ node }) => (
              <li
                key={node.id}
                data-version={node.id}
                aria-current={id === node.id || undefined}
                onClick={() => pick(node.id)}
              >
                {compact(node)}
              </li>
            ))}
          </ul>
        ) : (
          <table style={{ width: total + actionWidth }}>
            <colgroup>
              {showGraph && <col style={{ width: railWidth }} />}
              {fields.map(({ c, width }) => (
                <col key={c.id} style={{ width }} />
              ))}
              <col style={{ width: actionWidth }} />
            </colgroup>
            <thead>
              <tr>
                {showGraph && <th className="mc-rail">关系</th>}
                {fields.map(({ c, width, style }) => (
                  <th
                    key={c.id}
                    data-column-id={c.id}
                    data-target={drag.target === c.id}
                    style={style}
                  >
                    {!c.pinned && drag.grip(c.id, c.label)}
                    {c.label}
                    <ColumnResizeHandle
                      label={c.label}
                      width={width}
                      onWidthChange={(w) =>
                        update({
                          ...state,
                          widths: { ...state.widths, [c.id]: w },
                        })
                      }
                    />
                  </th>
                ))}
                <th>{actionLabel}</th>
              </tr>
            </thead>
            <tbody>
              {first > 0 && (
                <tr aria-hidden>
                  <td style={{ height: first * 36, padding: 0 }} />
                </tr>
              )}
              {rows.slice(first, end).map(({ node: v, lane, rails }) => {
                const x = (i: number) => 19 + i * 17;
                const color = railColor(lane);
                return (
                  <ContextMenu
                    key={v.id}
                    label={"版本 " + v.id}
                    items={[
                      {
                        id: "copy",
                        label: "复制版本标识",
                        onSelect: () => void copy(v.id),
                      },
                      ...(menuItems?.(v) ?? []),
                    ]}
                    trigger={
                      <tr
                        aria-selected={id === v.id}
                        data-version={v.id}
                        onClick={() => pick(v.id)}
                        onMouseEnter={() => setHover(v.id)}
                        onMouseLeave={() => setHover("")}
                      >
                        {showGraph && (
                          <td className="mc-rail">
                            <svg
                              width={railWidth}
                              height="36"
                              role="img"
                              aria-label={
                                v.parentIds === undefined
                                  ? "父版本未知"
                                  : v.parentIds.length
                                    ? "父版本 " + v.parentIds.join(",")
                                    : "根版本"
                              }
                            >
                              {rails.map((r, i) => (
                                <path
                                  key={i}
                                  d={
                                    r.start
                                      ? "M" +
                                        x(r.from) +
                                        " 18 C" +
                                        x(r.from) +
                                        " 29 " +
                                        x(r.to) +
                                        " 24 " +
                                        x(r.to) +
                                        " 36"
                                      : "M" +
                                        x(r.from) +
                                        " 0V" +
                                        (r.end ? 18 : 36)
                                  }
                                  fill="none"
                                  stroke={railColor(r.to)}
                                  strokeWidth={path?.has(r.target) ? 2.5 : 1.6}
                                  opacity={
                                    !path || path.has(r.target) ? 0.85 : 0.25
                                  }
                                  strokeDasharray={
                                    r.pending ? "3 3" : undefined
                                  }
                                />
                              ))}
                              {v.id === currentId && (
                                <circle
                                  cx={x(lane)}
                                  cy={18}
                                  r={8}
                                  fill="none"
                                  stroke={color}
                                />
                              )}
                              <circle
                                cx={x(lane)}
                                cy={18}
                                r={4.5}
                                fill={
                                  v.parentIds === undefined
                                    ? "var(--mc-paper)"
                                    : color
                                }
                                stroke={color}
                                strokeWidth={1.5}
                              />
                            </svg>
                          </td>
                        )}
                        {fields.map(({ c, style }, i) => (
                          <td
                            key={c.id}
                            style={style}
                            title={String(c.value(v))}
                          >
                            {i === 0 && renderTitle ? (
                              renderTitle(v)
                            ) : i === 0 ? (
                              <button
                                type="button"
                                className="mc-cut"
                                aria-label={v.title}
                              >
                                {c.render?.(v) ?? c.value(v)}
                              </button>
                            ) : (
                              (c.render?.(v) ?? c.value(v))
                            )}
                          </td>
                        ))}
                        <td onClick={(e) => e.stopPropagation()}>
                          {renderActions?.(v) ?? (
                            <Button
                              variant="ghost"
                              className="mc-small"
                              onClick={() => copy(v.id)}
                            >
                              复制
                            </Button>
                          )}
                        </td>
                      </tr>
                    }
                  />
                );
              })}
              {end < rows.length && (
                <tr aria-hidden>
                  <td
                    style={{ height: (rows.length - end) * 36, padding: 0 }}
                  />
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
export * from "./version-details.js";
export * from "./version-explorer.js";
