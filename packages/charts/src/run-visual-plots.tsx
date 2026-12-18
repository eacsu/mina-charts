import { CompactBars, type CompactBarsProps } from "./compact-plots.js";
import { useEffect, useId, useRef, useState, type CSSProperties, type HTMLAttributes } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZIndexLayer,
} from "recharts";
import { runColor } from "./charts/colors.js";
import { barHoverCursor, lineStrokeWidth } from "./charts/appearance.js";
import { RangeZoom, useRangeZoom, visibleRows, ZoomReset } from "./charts/range-zoom.js";
import { NearestCurveMarker } from "./charts/nearest-curve-marker.js";
import { asObject, number, type TableData, type VisualDefinition } from "./run-visual-data.js";

export function Histogram({ value, compact, label, formatValue }: { value: unknown; compact?: boolean } & Omit<CompactBarsProps,"data">) {
  const { bins, values } = asObject(value);
  if (!Array.isArray(bins) || !Array.isArray(values) || bins.length !== values.length + 1)
    return <p className="notice">直方图数据不完整。</p>;
  const data = values.flatMap((count, i) =>
    number(count) !== undefined && number(bins[i]) !== undefined && number(bins[i + 1]) !== undefined
      ? [{ bin: `${bins[i]} – ${bins[i + 1]}`, count }]
      : [],
  );
  if (compact) return <CompactBars label={label} formatValue={formatValue} data={data.map((d,i)=>({id:String(i),label:d.bin,value:d.count}))} />;
  return (
    <div className="run-visual-plot">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid stroke="var(--mc-border)" vertical={false} />
          <XAxis dataKey="bin" tick={{ fill: "var(--mc-text-secondary)", fontSize: 10 }} />
          <YAxis tick={{ fill: "var(--mc-text-secondary)", fontSize: 10 }} />
          <Tooltip cursor={barHoverCursor} />
          <Bar dataKey="count" name="计数" fill="var(--mc-accent-strong)" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function useMatrixHint() {
  const listeners = useRef<AbortController | null>(null);
  const tip = useRef<HTMLSpanElement>(null);
  useEffect(() => () => listeners.current?.abort(), []);
  function show(target: HTMLElement, text: string) {
    const node = tip.current;
    if (!node) return;
    hide();
    node.textContent = text;
    const rect = target.getBoundingClientRect();
    node.showPopover();
    const x = rect.left + (rect.width - node.offsetWidth) / 2;
    node.style.left = Math.max(8, Math.min(x, innerWidth - node.offsetWidth - 8)) + "px";
    node.style.top = (rect.top > node.offsetHeight + 8
      ? rect.top - node.offsetHeight - 6
      : rect.bottom + 6) + "px";
    const controller = new AbortController();
    listeners.current = controller;
    const options = { signal: controller.signal, capture: true };
    window.addEventListener("scroll", hide, options);
    window.addEventListener("resize", hide, options);
    window.addEventListener("keydown", event => {
      if (event.key === "Escape") hide();
    }, options);
  }
  function hide() {
    listeners.current?.abort();
    tip.current?.hidePopover();
  }
  function trigger(text: string): HTMLAttributes<HTMLElement> {
    return {
      "aria-description": text,
      onPointerEnter(event) {
        if (event.pointerType !== "touch") show(event.currentTarget, text);
      },
      onPointerLeave(event) {
        if (event.pointerType !== "touch") hide();
      },
      onFocus: event => show(event.currentTarget, text),
      onClick(event) {
        event.currentTarget.focus();
        show(event.currentTarget, text);
      },
      onBlur: hide,
    };
  }
  return {
    trigger,
    tooltip: <span ref={tip} role="tooltip" popover="manual" className="matrix-tip" />,
  };
}

export function ConfusionMatrix({
  table,
  definition = { name: "", spec: "", fields: {}, strings: {} },
}: {
  table: TableData;
  definition?: VisualDefinition;
}) {
  const mode = useId();
  const hint = useMatrixHint();
  const [normalized, setNormalized] = useState(false);
  const { columns, data } = table;
  const fields = definition.fields;
  const actual = columns.indexOf(fields.Actual || fields.actual || "Actual");
  const predicted = columns.indexOf(fields.Predicted || fields.predicted || "Predicted");
  const count = columns.indexOf(fields.nPredictions || fields.count || "nPredictions");
  const labels = [
    ...new Set(data.flatMap((row) => [String(row[actual] ?? ""), String(row[predicted] ?? "")])),
  ].filter(Boolean);
  const totals = new Map<string, number>();
  const records = new Map<string, Map<string, number>>();
  for (const row of data) {
    const label = String(row[actual]);
    const match = String(row[predicted]);
    const cells = records.get(label) ?? new Map<string, number>();
    const amount = number(row[count]) ?? 0;
    totals.set(match, (totals.get(match) ?? 0) + amount);
    cells.set(match, (cells.get(match) ?? 0) + amount);
    records.set(label, cells);
  }
  function header(axis: "row" | "col", label: string, total: number) {
    const correct = records.get(label)?.get(label) ?? 0;
    const metric = axis === "row" ? "召回率" : "精确率";
    const rate = total ? (100 * correct / total).toFixed(1) + "%" : "—";
    return (
      <th key={label} scope={axis}>
        <button type="button" {...hint.trigger(`${label} · ${metric} ${rate}（${correct} / ${total}）`)}>
          {label}
        </button>
      </th>
    );
  }
  const max = Array.from(records.values()).reduce((max, row) => Math.max(max, ...row.values()), 1);
  if (!labels.length || actual < 0 || predicted < 0 || count < 0)
    return <p className="notice">混淆矩阵需要实际类别、预测类别和计数。</p>;
  return (
    <>
      <div className="matrix-modes" role="radiogroup" aria-label="矩阵显示方式">
        {["计数", "百分比"].map((label, index) => (
          <label key={label} title={index ? "按真实类别归一化" : "样本数量"}>
            <input
              type="radio"
              name={mode}
              checked={normalized === (index === 1)}
              onChange={() => setNormalized(index === 1)}
            />
            {label}
          </label>
        ))}
      </div>
      <div className="run-table-scroll run-matrix-scroll" tabIndex={0}>
        <table
          className="run-confusion"
          aria-label="混淆矩阵"
          style={{ "--classes": labels.length } as CSSProperties}
        >
          <thead>
            <tr>
              <td className="matrix-axis" />
              <td className="matrix-label" />
              <th scope="colgroup" colSpan={labels.length}>预测类别</th>
            </tr>
            <tr>
              <td colSpan={2} />
              {labels.map(label => header("col", label, totals.get(label) ?? 0))}
            </tr>
          </thead>
          <tbody>
            {labels.map((actualLabel, index) => {
              const row = records.get(actualLabel);
              const total = [...(row?.values() ?? [])].reduce((sum, value) => sum + value, 0);
              return (
                <tr key={actualLabel}>
                  {index === 0 && (
                    <th scope="rowgroup" rowSpan={labels.length}>
                      <span>真实类别</span>
                    </th>
                  )}
                  {header("row", actualLabel, total)}
                  {labels.map((predictedLabel) => {
                    const value = row?.get(predictedLabel) ?? 0;
                    const strength = normalized ? (total ? value / total : 0) : value / max;
                    const intensity = Math.sqrt(Math.max(0, Math.min(1, strength)));
                    return (
                      <td
                        key={predictedLabel}
                        data-strong={intensity >= 0.72}
                        tabIndex={-1}
                        {...hint.trigger(`${actualLabel} → ${predictedLabel} · ${value} 条`)}
                        style={{ "--intensity": intensity * 100 + "%" } as CSSProperties}
                      >
                        {normalized ? (100 * strength).toFixed(1) + "%" : value}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {hint.tooltip}
      </div>
    </>
  );
}

function fieldIndex(table: TableData, field: string | undefined, fallback: string[], index = -1) {
  for (const candidate of [field, ...fallback]) {
    if (!candidate) continue;
    const found = table.columns.indexOf(candidate);
    if (found >= 0) return found;
  }
  return index;
}

export function TableChart({ table, definition }: { table: TableData; definition: VisualDefinition }) {
  const spec = definition.spec;
  const { range, setRange } = useRangeZoom(JSON.stringify([spec, definition.fields]));
  if (/confusion_matrix/.test(spec)) return <ConfusionMatrix table={table} definition={definition} />;
  const { fields } = definition;
  const bar = /\/bar\/|feature_importances|class_proportions|\/metrics\//.test(spec);
  const scatter = /\/scatter\/|residuals_plot|outliers/.test(spec);
  const histogram = /\/histogram\//.test(spec);
  const recall = table.columns.findIndex((name) => name.toLowerCase() === "recall");
  const precision = table.columns.findIndex((name) => name.toLowerCase() === "precision");
  const precisionRecall = spec.includes("/area-under-curve/") && recall >= 0 && precision >= 0;
  const xIndex = precisionRecall
    ? recall
    : fieldIndex(
        table,
        fields.x || fields.label || fields.value,
        ["step", "x", "label", "class", "Feature", "Metric", "false_positive_rate", "recall"],
        0,
      );
  const yIndex = precisionRecall
    ? precision
    : fieldIndex(
        table,
        fields.y || (bar ? fields.value : fields.lineVal),
        ["value", "lineVal", "height", "y", "true_positive_rate", "precision"],
        1,
      );
  const groupIndex = fieldIndex(table, fields.stroke || fields.class || fields.lineKey || fields.color, [
    "class",
    "lineKey",
    "series",
  ]);
  const points = table.data.flatMap((row) => {
    const x = bar ? row[xIndex] : number(row[xIndex]);
    const y = number(row[yIndex]);
    if (typeof x !== "string" && typeof x !== "number") return [];
    return [{ x, y, group: groupIndex >= 0 ? String(row[groupIndex]) : "" }];
  });
  if (histogram) {
    const values = table.data.flatMap((row) => number(row[xIndex]) ?? []);
    if (!values.length) return <p className="notice">没有可绘制的数值。</p>;
    const min = Math.min(...values);
    const width = (Math.max(...values) - min) / 20 || 1;
    const count = Array<number>(20).fill(0);
    values.forEach((value) => count[Math.min(19, Math.floor((value - min) / width))]++);
    return (
      <Histogram
        value={{
          values: count,
          bins: Array.from({ length: 21 }, (_, i) => Number((min + width * i).toPrecision(6))),
        }}
      />
    );
  }
  if (!points.some((point) => point.y !== undefined)) return <p className="notice">没有可绘制的数值。</p>;
  const names = [...new Set(points.map((point) => point.group))];
  const category = bar ? "category" : "number";
  const xTitle = precisionRecall ? "Recall" : definition.strings["x-axis-title"];
  const yTitle = precisionRecall ? "Precision" : definition.strings["y-axis-title"];
  const axis = (
    <XAxis
      type={category}
      domain={range}
      allowDataOverflow={!!range}
      dataKey="x"
      name={xTitle || table.columns[xIndex]}
      height={xTitle ? 38 : undefined}
      label={
        xTitle
          ? { value: xTitle, position: "insideBottomRight", fontSize: 11, fill: "var(--mc-text-secondary)" }
          : undefined
      }
      tick={{ fill: "var(--mc-text-secondary)", fontSize: 11 }}
    />
  );
  const common = (
    <>
      <CartesianGrid stroke="var(--mc-border)" vertical={false} />
      {axis}
      <YAxis
        type="number"
        domain={range ? ["auto", "auto"] : undefined}
        dataKey={scatter ? "y" : undefined}
        width={yTitle ? 48 : undefined}
        label={
          yTitle
            ? {
                value: yTitle,
                angle: -90,
                position: "insideLeft",
                fontSize: 11,
                fill: "var(--mc-text-secondary)",
              }
            : undefined
        }
        tick={{ fill: "var(--mc-text-secondary)", fontSize: 11 }}
      />
      <Tooltip cursor={bar ? barHoverCursor : undefined} />
    </>
  );
  const lines = new Map<string | number, Record<string, number | string>>();
  for (const point of points) {
    const row = lines.get(point.x) ?? { x: point.x };
    if (point.y !== undefined) row["line-" + names.indexOf(point.group)] = point.y;
    lines.set(point.x, row);
  }
  const projected = [...lines.values()].sort((a, b) =>
    typeof a.x === "number" && typeof b.x === "number" ? a.x - b.x : 0,
  );
  const rows = visibleRows(projected, "x", range);
  return (
    <div className="run-visual-plot">
      {range && <ZoomReset reset={() => setRange(undefined)} />}
      <ResponsiveContainer width="100%" height="100%">
        {bar ? (
          <BarChart data={points}>
            {common}
            <Bar
              dataKey="y"
              name={table.columns[yIndex]}
              fill="var(--mc-accent-strong)"
              isAnimationActive={false}
            />
          </BarChart>
        ) : scatter ? (
          <ScatterChart>
            {common}
            {names.map((name) => (
              <Scatter
                key={name}
                name={name || table.columns[yIndex]}
                data={points.filter((point) => point.group === name)}
                fill={runColor(name)}
                isAnimationActive={false}
              />
            ))}
          </ScatterChart>
        ) : (
          <LineChart data={rows}>
            {common}
            {names.some(Boolean) && <Legend />}
            {names.map((name, index) => {
              const dataKey = "line-" + index;
              const singlePoint = rows.filter((row) => typeof row[dataKey] === "number").length === 1;
              return (
                <Line
                  key={name}
                  name={name || table.columns[yIndex]}
                  dataKey={dataKey}
                  dot={singlePoint}
                  activeDot={false}
                  connectNulls
                  stroke={runColor(name)}
                  strokeWidth={lineStrokeWidth}
                  isAnimationActive={false}
                />
              );
            })}
            <ZIndexLayer zIndex={3000}>
              <NearestCurveMarker
                rows={rows}
                xKey="x"
                curves={names.map((name, index) => ({ key: "line-" + index, color: runColor(name) }))}
              />
              <RangeZoom rows={rows} xKey="x" setRange={setRange} />
            </ZIndexLayer>
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
