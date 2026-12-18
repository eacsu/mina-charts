import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import { paletteStroke } from "./charts/colors.js";
import { type DistributionItem } from "./charts/distribution.js";

export interface TimeSeriesProps {
  label: string;
  /** ISO calendar dates in display order, one sample per day. */
  dates: readonly string[];
  series: readonly {
    label: string;
    values: readonly (number | null)[];
    color?: string;
  }[];
  compact?: boolean;
  formatTick?: (date: string) => string;
  formatValue?: (value: number) => string;
  integers?: boolean;
}

export function TimeSeriesChart({
  label,
  dates,
  series,
  compact,
  formatTick = (d) => d.slice(5).replace("-", "/"),
  formatValue = (n) => n.toLocaleString(),
  integers,
}: TimeSeriesProps) {
  const rows = dates.map((date, i) => ({
    date,
    ...Object.fromEntries(
      series.map((s, j) => [
        j,
        Number.isFinite(s.values[i]) ? s.values[i] : null,
      ]),
    ),
  }));
  if (!dates.length || !series.length)
    return <span role="status">暂无数据</span>;
  return (
    <div className="mc-time-series" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart
          data={rows}
          margin={
            compact
              ? { top: 6, bottom: 6, left: 4, right: 4 }
              : { top: 8, right: 18, left: 0, bottom: 0 }
          }
        >
          {!compact && (
            <CartesianGrid vertical={false} stroke="var(--mc-border)" />
          )}
          <XAxis
            dataKey="date"
            hide={compact}
            tickFormatter={formatTick}
            interval="preserveStartEnd"
            minTickGap={28}
            tickLine={false}
            axisLine={false}
            stroke="var(--mc-text-secondary)"
          />
          <YAxis
            hide={compact}
            allowDecimals={!integers}
            width="auto"
            tickLine={false}
            axisLine={false}
            stroke="var(--mc-text-secondary)"
          />
          <Tooltip
            isAnimationActive={false}
            allowEscapeViewBox={{ y: true }}
            contentStyle={{
              background: "var(--mc-surface)",
              color: "var(--mc-text-primary)",
              border: "1px solid var(--mc-border)",
            }}
            formatter={(v) =>
              typeof v === "number" ? formatValue(v) : String(v)
            }
          />
          {!compact && series.length > 1 && <Legend align="left" />}
          {series.map((s, i) => (
            <Line
              key={i}
              dataKey={String(i)}
              name={s.label}
              stroke={s.color ?? paletteStroke(i)}
              strokeWidth={compact ? 1.6 : 2}
              strokeDasharray={[undefined, "6 3", "2 3"][i % 3]}
              dot={dates.length === 1 || (!compact && dates.length <= 7)}
              activeDot={{ r: 3 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface CompactBarsProps {
  data: readonly DistributionItem[];
  label?: string;
  formatValue?: (value: number) => string;
}
/** Equal-width bins, including zero counts. Sized by the containing table cell. */
export function CompactBars({
  data,
  label,
  formatValue = String,
}: CompactBarsProps) {
  const values = data.filter((d) => Number.isFinite(d.value) && d.value >= 0);
  const max = values.reduce((m, d) => Math.max(m, d.value), 0);
  const title = (d: DistributionItem) => d.label + " · " + formatValue(d.value);
  return (
    <div
      className="mc-compact-bars"
      role="img"
      aria-label={label ?? values.map(title).join("，")}
    >
      {values.map((d) => (
        <i
          key={d.id}
          title={title(d)}
          style={{
            height: (max ? d.value / max : 0) * 100 + "%",
            backgroundColor: d.color,
          }}
        />
      ))}
    </div>
  );
}
