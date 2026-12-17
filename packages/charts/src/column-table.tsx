import { useState, type ReactNode } from "react";
import {
  clampColumnWidth,
  ColumnResizeHandle,
  useColumnReorder,
} from "./column-controls.js";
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
export function ColumnTable<Row>({
  columns,
  rows,
  rowKey,
  label,
  layout,
  onChange,
}: ColumnTableProps<Row>) {
  const [state, set] = useState<ColumnLayout>({
    order: [],
    widths: {},
    sort: [],
  });
  const view = layout ?? state;
  const byId = new Map(columns.map((c) => [c.id, c]));
  const ordered = Array.from(new Set([...view.order, ...byId.keys()]))
    .flatMap((id) => byId.get(id) ?? [])
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  const order = ordered.map((c) => c.id);
  const width = (c: TableColumn<Row>) =>
    clampColumnWidth(view.widths[c.id] ?? c.width ?? 145);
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
  const reorder = useColumnReorder(
    order,
    (from, to) => !byId.get(from)?.pinned && !byId.get(to)?.pinned,
    (order) => apply({ order }),
  );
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
              : String(x).localeCompare(String(y), undefined, {
                  numeric: true,
                });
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
              return (
                <th
                  key={id}
                  scope="col"
                  style={positions[i]}
                  data-pinned={c.pinned || undefined}
                  data-column-id={id}
                  data-target={reorder.target === id || undefined}
                  aria-sort={
                    sort ? (sort.desc ? "descending" : "ascending") : "none"
                  }
                >
                  <div>
                    {!c.pinned && reorder.grip(id, c.label)}
                    <button
                      type="button"
                      title={c.label + " · Shift 点击多列排序"}
                      onClick={(e) => {
                        const next = e.shiftKey ? [...view.sort] : [];
                        if (e.shiftKey && sort) next.splice(rank, 1);
                        if (!sort?.desc)
                          next.splice(
                            e.shiftKey && sort ? rank : next.length,
                            0,
                            { id, desc: !!sort },
                          );
                        apply({ sort: next });
                      }}
                    >
                      {c.label}
                      {sort
                        ? (sort.desc ? " ↓" : " ↑") +
                          (view.sort.length > 1 ? rank + 1 : "")
                        : ""}
                    </button>
                    <ColumnResizeHandle
                      label={c.label}
                      width={width(c)}
                      onWidthChange={(size) =>
                        apply({ widths: { ...view.widths, [id]: size } })
                      }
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
                <td
                  key={c.id}
                  style={positions[i]}
                  data-pinned={c.pinned || undefined}
                >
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
