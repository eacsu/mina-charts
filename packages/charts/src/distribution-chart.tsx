import { useRef, useState, type PointerEvent } from "react";
import { Sector } from "recharts";
import { distributionData, type DistributionItem } from "./charts/distribution.js";
import { VisualIcon } from "./charts/icon.js";

const names = {
  donut: "环形图",
  pie: "饼图",
  bar: "横向条形图",
  column: "纵向柱状图",
  stacked: "百分比堆叠条形图",
};
export type DistributionKind = keyof typeof names;

export function DistributionTypePicker({
  value,
  onChange,
  kinds = Object.keys(names) as DistributionKind[],
}: {
  value: DistributionKind;
  onChange: (value: DistributionKind) => void;
  kinds?: readonly DistributionKind[];
}) {
  return (
    <div className="mc-distribution-picker" role="group" aria-label="图表类型">
      {kinds.map((kind) => (
        <button
          key={kind}
          type="button"
          title={names[kind]}
          aria-label={names[kind]}
          aria-pressed={value === kind}
          onClick={() => onChange(kind)}
        >
          <VisualIcon name={kind} />
        </button>
      ))}
    </div>
  );
}

export interface DistributionProps {
  data: readonly DistributionItem[];
  label: string;
  totalLabel?: string;
  /** Optional denominator for partially reported horizontal bars. */
  population?: number;
  emptyText?: string;
  formatValue?: (value: number) => string;
  formatPercent?: (share: number) => string;
  onSelect?: (item: DistributionItem) => void;
}

const number = new Intl.NumberFormat("zh-CN", { maximumSignificantDigits: 12 });
const percent = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 });
const percentage = (share: number) => (share < 0.0005 ? "<0.1%" : percent.format(share));

export function DistributionChart({
  kind,
  data,
  label,
  totalLabel = "总计",
  population,
  emptyText = "暂无数据",
  formatValue = number.format,
  formatPercent = percentage,
  onSelect,
}: DistributionProps & { kind: DistributionKind }) {
  const root = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ id: string; x?: number; y?: number }>();
  const { total, items } = distributionData(data, kind === "bar" ? population : undefined);
  const active = items.find((item) => item.id === hover?.id);
  const radial = kind === "pie" || kind === "donut";
  const bars = kind === "bar" || kind === "column";

  function point(event: PointerEvent, id: string) {
    if (event.pointerType === "touch") return;
    const rect = root.current!.getBoundingClientRect();
    const margin = Math.min(112, rect.width / 2);
    setHover({
      id,
      x: Math.max(margin, Math.min(rect.width - margin, event.clientX - rect.left)),
      y: event.clientY - rect.top,
    });
  }

  const summary = (
    <div className="mc-distribution-total">
      <strong title={formatValue(total)}>{formatValue(total)}</strong>
      <span>{totalLabel}</span>
    </div>
  );

  const list = (
    <div className="mc-distribution-list">
      {items.map((item) => {
        const { id, label, color, value, share, relative } = item;
        const amount = formatValue(value);
        const ratio = formatPercent(share);
        const Row = onSelect ? "button" : "div";
        return (
          <Row
            key={id}
            className="mc-distribution-row"
            type={onSelect ? "button" : undefined}
            aria-label={onSelect ? [label, amount, ratio].join(" · ") : undefined}
            data-active={active?.id === id || undefined}
            onPointerEnter={() => setHover({ id })}
            onPointerMove={bars ? (event) => point(event, id) : undefined}
            onPointerLeave={() => setHover(undefined)}
            onFocus={() => setHover({ id })}
            onBlur={() => setHover(undefined)}
            onClick={onSelect && (() => onSelect(item))}
          >
            {!bars && <span className="mc-distribution-dot" style={{ backgroundColor: color }} />}
            <span className="mc-distribution-label" title={label}>
              {label}
            </span>
            {bars && (
              <span className="mc-distribution-track">
                {kind === "column" && (
                  <strong title={amount} style={{ bottom: relative * 100 + "%" }}>
                    {amount}
                  </strong>
                )}
                <span
                  style={{
                    backgroundColor: color,
                    [kind === "bar" ? "width" : "height"]: relative * 100 + "%",
                  }}
                />
              </span>
            )}
            {kind !== "column" && <strong title={amount}>{amount}</strong>}
            <span className="mc-distribution-percent">{ratio}</span>
          </Row>
        );
      })}
    </div>
  );

  return (
    <div
      className="mc-distribution"
      role="group"
      aria-label={label}
      ref={root}
      data-kind={kind}
      data-interactive={!!onSelect}
      onKeyDown={(event) => {
        if (event.key === "Escape") setHover(undefined);
      }}
    >
      {!items.length ? (
        <div className="mc-distribution-empty" role="status">
          {emptyText}
        </div>
      ) : (
        <div className="mc-distribution-layout">
          {!bars && (
            <div className="mc-distribution-plot" aria-hidden="true">
              {radial ? (
                <svg viewBox="0 0 200 200">
                  {items.map((item) => (
                    <g
                      key={item.id}
                      data-muted={!!active && active.id !== item.id}
                      onPointerMove={(event) => point(event, item.id)}
                      onPointerLeave={() => setHover(undefined)}
                      onClick={onSelect && (() => onSelect(item))}
                    >
                      <Sector
                        cx={100}
                        cy={100}
                        innerRadius={kind === "donut" ? 74 : 0}
                        outerRadius={100}
                        startAngle={90 - item.start * 360}
                        endAngle={90 - item.end * 360}
                        fill={item.color}
                      />
                    </g>
                  ))}
                </svg>
              ) : (
                items.map((item) => (
                  <span
                    key={item.id}
                    data-muted={!!active && active.id !== item.id}
                    style={{ width: item.share * 100 + "%", backgroundColor: item.color }}
                    onPointerMove={(event) => point(event, item.id)}
                    onPointerLeave={() => setHover(undefined)}
                    onClick={onSelect && (() => onSelect(item))}
                  />
                ))
              )}
            </div>
          )}
          {summary}
          {list}
        </div>
      )}
      {active && hover?.x !== undefined && (
        <div className="mc-distribution-tip" role="tooltip" style={{ left: hover.x, top: hover.y }}>
          {active.label} · {formatValue(active.value)} · {formatPercent(active.share)}
        </div>
      )}
    </div>
  );
}

export function DonutChart(props: DistributionProps) {
  return <DistributionChart {...props} kind="donut" />;
}
export function PieChart(props: DistributionProps) {
  return <DistributionChart {...props} kind="pie" />;
}
export function HorizontalBarChart(props: DistributionProps) {
  return <DistributionChart {...props} kind="bar" />;
}
export function ColumnChart(props: DistributionProps) {
  return <DistributionChart {...props} kind="column" />;
}
export function PercentStackedBarChart(props: DistributionProps) {
  return <DistributionChart {...props} kind="stacked" />;
}
