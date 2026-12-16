import { useRef, useState, type ReactNode } from "react";
export interface TableColumn<Row> {
  id: string;
  label: string;
  width?: number;
  pinned?: boolean;
  value: (row: Row) => number | string;
  render?: (row: Row) => ReactNode;
}
export type ColumnLayout = {
  order: string[];
  widths: Record<string, number>;
  sort: { id: string; desc: boolean }[];
};
export interface ColumnTableProps<Row> {
  columns: TableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  label: string;
  layout?: ColumnLayout;
  onChange?: (layout: ColumnLayout) => void;
}
const clamp = (width: number) => Math.max(95, Math.min(700, width));
export function ColumnTable<Row>({ columns, rows, rowKey, label, layout, onChange }: ColumnTableProps<Row>) {
  const [state, set] = useState<ColumnLayout>({ order: [], widths: {}, sort: [] });
  const view = layout ?? state;
  const resize = useRef<{ x: number; size: number; pointer: number } | undefined>(undefined);
  const [target, hover] = useState<string>();
  const drag = useRef<string | undefined>(undefined);
  const byId = new Map(columns.map((c) => [c.id, c]));
  const ordered = Array.from(new Set([...view.order, ...byId.keys()]))
    .flatMap((id) => byId.get(id) ?? [])
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  const order = ordered.map((c) => c.id);
  const width = (c: TableColumn<Row>) => clamp(view.widths[c.id] ?? c.width ?? 145);
  let offset = 0;
  const positions = ordered.map((c) => {
    const left = offset;
    offset += width(c);
    return c.pinned ? { left } : undefined;
  });
  function apply(patch: Partial<ColumnLayout>) {
    const next = { ...view, ...patch };
    set(next);
    onChange?.(next);
  }
  function move(from: string, to: string) {
    if (from === to || !byId.has(from) || !byId.has(to) || byId.get(from)?.pinned || byId.get(to)?.pinned)
      return;
    const next = order.filter((id) => id !== from);
    next.splice(order.indexOf(to), 0, from);
    apply({ order: next });
  }
  const sorted = view.sort.length
    ? [...rows].sort((a, b) => {
        for (const s of view.sort) {
          const c = byId.get(s.id);
          if (!c) continue;
          const x = c.value(a),
            y = c.value(b);
          const result =
            typeof x === "number" && typeof y === "number"
              ? x - y
              : String(x).localeCompare(String(y), undefined, { numeric: true });
          if (result) return s.desc ? -result : result;
        }
        return 0;
      })
    : rows;
  return (
    <div className="mc-columns" tabIndex={0} role="region" aria-label={label}>
      <table aria-label={label} style={{ width: offset }}>
        <colgroup>
          {ordered.map((c) => (
            <col key={c.id} style={{ width: width(c) }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {ordered.map((c, i) => {
              const { id } = c,
                rank = view.sort.findIndex((s) => s.id === id),
                sort = view.sort[rank];
              const size = (n: number) => apply({ widths: { ...view.widths, [id]: clamp(n) } });
              return (
                <th
                  key={id}
                  scope="col"
                  style={positions[i]}
                  data-pinned={c.pinned || undefined}
                  data-target={target === id || undefined}
                  aria-sort={sort ? (sort.desc ? "descending" : "ascending") : "none"}
                >
                  <div>
                    {!c.pinned && (
                      <button
                        type="button"
                        className="mc-col-grip"
                        aria-label={"移动列 " + c.label}
                        onPointerDown={(e) => {
                          if (e.button !== 0 || !e.isPrimary) return;
                          drag.current = id;
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          if (drag.current !== id) return;
                          const table = e.currentTarget.closest("table");
                          const th = document.elementFromPoint(e.clientX, e.clientY)?.closest("th");
                          hover(
                            th && th.closest("table") === table && !th.dataset.pinned
                              ? order[th.cellIndex]
                              : undefined,
                          );
                        }}
                        onPointerUp={() => {
                          if (drag.current === id && target) move(id, target);
                          drag.current = undefined;
                          hover(undefined);
                        }}
                        onLostPointerCapture={() => {
                          drag.current = undefined;
                          hover(undefined);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                            e.preventDefault();
                            move(id, order[i + (e.key === "ArrowLeft" ? -1 : 1)]);
                          }
                        }}
                      >
                        ⠿
                      </button>
                    )}
                    <button
                      type="button"
                      title={c.label + " · Shift 点击多列排序"}
                      onClick={(e) => {
                        const next = e.shiftKey ? [...view.sort] : [];
                        if (e.shiftKey && sort) next.splice(rank, 1);
                        if (!sort?.desc)
                          next.splice(e.shiftKey && sort ? rank : next.length, 0, { id, desc: !!sort });
                        apply({ sort: next });
                      }}
                    >
                      {c.label}
                      {sort ? (sort.desc ? " ↓" : " ↑") + (view.sort.length > 1 ? rank + 1 : "") : ""}
                    </button>
                    <span
                      role="separator"
                      aria-label={"调整列宽 " + c.label}
                      tabIndex={0}
                      aria-orientation="vertical"
                      aria-valuemin={95}
                      aria-valuemax={700}
                      aria-valuenow={width(c)}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                          e.preventDefault();
                          size(width(c) + (e.key === "ArrowLeft" ? -16 : 16));
                        }
                      }}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || !e.isPrimary) return;
                        resize.current = { x: e.clientX, size: width(c), pointer: e.pointerId };
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={(e) => {
                        const r = resize.current;
                        if (r?.pointer === e.pointerId && e.currentTarget.hasPointerCapture(e.pointerId))
                          size(r.size + e.clientX - r.x);
                      }}
                      onLostPointerCapture={() => {
                        resize.current = undefined;
                      }}
                    />
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={rowKey(row)}>
              {ordered.map((c, i) => (
                <td key={c.id} style={positions[i]} data-pinned={c.pinned || undefined}>
                  {c.render ? c.render(row) : c.value(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
