import { parseExpression } from "./expression.js";
import { panelSources, panelTitle, type ChartSettings, type Metric, type VisualPanel } from "./model.js";
import type { MetricPoint } from "../metric-series.js";
export type Run = { id: string; name: string; project?: string; config?: Record<string, unknown> };
export type Point = {
  step: number;
  sdk_step?: number;
  timestamp: number | null;
  value: number;
  offset: number;
};
export type RawSeries = { run_id: string; metric: string; points: Point[] };
function point(raw: Point, value: number | null = raw.value): MetricPoint {
  return {
    value,
    globalStep: raw.sdk_step ?? raw.step,
    optimizerStep: null,
    epoch: null,
    timestamp: raw.timestamp === null ? null : raw.timestamp * 1000,
  };
}

export function makeMetric(
  panel: VisualPanel,
  runs: Run[],
  raw: RawSeries[],
  settings: ChartSettings,
): Metric {
  const label = panelTitle(panel);
  const result: Metric = { label, series: [] };
  const field = settings.axis === "field" ? settings.axisField : undefined;
  const xByRun = new Map<string, Map<number, number>>();
  if (field) {
    for (const item of raw) {
      if (item.metric !== field) continue;
      const byStep = new Map<number, number>();
      for (const sample of item.points)
        if (Number.isFinite(sample.value)) byStep.set(sample.step, sample.value);
      xByRun.set(item.run_id, byStep);
    }
  }
  function coordinates(runId: string, samples: { point: Point; value: number | null }[]) {
    if (!field) return samples.map((sample) => point(sample.point, sample.value));
    const byStep = xByRun.get(runId);
    if (!byStep) return [];
    const paired = new Map<number, { point: Point; value: number }>();
    for (const sample of samples) {
      const x = byStep.get(sample.point.step);
      if (x === undefined || sample.value === null || !Number.isFinite(sample.value)) continue;
      const previous = paired.get(x)?.point;
      if (
        !previous ||
        sample.point.step > previous.step ||
        (sample.point.step === previous.step && sample.point.offset >= previous.offset)
      ) {
        paired.set(x, { point: sample.point, value: sample.value });
      }
    }
    return [...paired]
      .sort(([a], [b]) => a - b)
      .map(([x, sample]) => ({
        ...point(sample.point, sample.value),
        globalStep: x,
      }));
  }
  if (panel.options.expression) {
    let expression;
    try {
      expression = parseExpression(panel.options.expression);
    } catch {
      return result;
    }
    const sources = new Set(expression.metrics);
    for (const run of runs) {
      const rows = new Map<number, { point: Point; values: Map<string, number> }>();
      for (const series of raw.filter((item) => item.run_id === run.id)) {
        if (!sources.has(series.metric)) continue;
        for (const sample of series.points) {
          const coordinate = field
            ? sample.step
            : settings.axis === "timestamp"
              ? sample.timestamp
              : (sample.sdk_step ?? sample.step);
          if (coordinate === null) continue;
          const row = rows.get(coordinate) ?? { point: sample, values: new Map() };
          row.values.set(series.metric, sample.value);
          rows.set(coordinate, row);
        }
      }
      result.series.push({
        id: run.id,
        name: label,
        label: run.name,
        runId: run.id,
        runName: run.name,
        points: coordinates(
          run.id,
          [...rows]
            .sort(([a], [b]) => a - b)
            .map(([, row]) => ({ point: row.point, value: expression.evaluate(row.values) })),
        ),
      });
    }
  } else {
    const sources = new Set(panelSources(panel));
    const multiple = (panel.options.metrics?.length ?? 0) > 1;
    for (const item of raw) {
      const run = runs.find((run) => run.id === item.run_id);
      if (!run || !sources.has(item.metric)) continue;
      result.series.push({
        id: JSON.stringify([run.id, item.metric]),
        name: item.metric,
        label: multiple ? `${run.name} · ${item.metric}` : run.name,
        runId: run.id,
        runName: run.name,
        points: field
          ? coordinates(
              run.id,
              item.points.map((sample) => ({ point: sample, value: sample.value })),
            )
          : item.points.map((sample) => point(sample)),
      });
    }
  }
  const groupBy = settings.groupBy;
  if (!groupBy || groupBy === "none") return result;
  const groups = new Map<
    string,
    { name: string; field: string; runs: Map<number, Map<string, MetricPoint>> }
  >();
  for (const series of result.series) {
    const run = runs.find((run) => run.id === series.runId)!;
    const field =
      groupBy === "project" ? (run.project ?? "未记录") : String(run.config?.[groupBy] ?? "未记录");
    const key = JSON.stringify([field, series.name]);
    const group = groups.get(key) ?? { name: series.name, field, runs: new Map() };
    for (const sample of series.points) {
      const x = settings.axis === "timestamp" ? sample.timestamp : sample.globalStep;
      if (x == null) continue;
      const perRun = group.runs.get(x) ?? new Map<string, MetricPoint>();
      perRun.set(run.id, sample);
      group.runs.set(x, perRun);
    }
    groups.set(key, group);
  }
  result.series = [...groups].map(([key, group]) => ({
    id: key,
    runId: key,
    name: group.name,
    runName: group.field,
    label: `${group.field} · ${group.name}（均值）`,
    points: [...group.runs]
      .sort(([a], [b]) => a - b)
      .flatMap(([, values]) => {
        const points = [...values.values()].filter((item) => item.value !== null);
        return points.length
          ? [
              {
                ...points[0],
                value: points.reduce((sum, point) => sum + (point.value ?? 0) / points.length, 0),
              },
            ]
          : [];
      }),
  }));
  return result;
}

export function panelRuns<T extends Run>(runs: T[], maxRuns?: number) {
  return maxRuns ? runs.slice(0, maxRuns) : runs;
}
