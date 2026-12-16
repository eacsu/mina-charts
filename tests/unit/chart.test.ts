import { expect, it } from "vitest";
import {
  parseExpression,
  metricChart,
  smoothSegment,
  makeMetric,
  resolveChartSettings,
  defaultSettings,
  SeriesQueue,
  runColor,
  readHistogram,
  tableComparisonPlot,
} from "@eacsu/mina-charts/core";
import { quoteCsv } from "@eacsu/mina-charts";
it("表达式对齐、缺数和除零", () => {
  const expr = parseExpression('metric("a") + 2 * metric("b") / 4');
  expect(
    expr.evaluate(
      new Map([
        ["a", 3],
        ["b", 4],
      ]),
    ),
  ).toBe(5);
  expect(expr.evaluate(new Map())).toBeNull();
  expect(parseExpression('metric("x")/0').evaluate(new Map([["x", 5]]))).toBeNull();
  expect(() => parseExpression("other()")).toThrow();
});
it("平滑及显式空值断线", () => {
  for (const smoothingMethod of ["ema", "time", "average", "gaussian"] as const) {
    const values = smoothSegment([1, 3, 4], [0, 1, 3], { smoothing: 0.5, smoothingMethod });
    expect(values[1]).toBeGreaterThan(1);
    expect(values[2]).toBeLessThan(4);
  }
  const result = metricChart(
    [
      {
        name: "x",
        label: "x",
        id: "x",
        points: [1, null, 4].map((value, i) => ({ value, globalStep: i, epoch: null, optimizerStep: null })),
      },
    ],
    { smoothing: 0.7 },
  );
  expect(result.lines).toHaveLength(2);
  expect(result.rows[1].series_0_1).toBe(4);
});
it("自定义字段去重、分组与范围继承", () => {
  const runs = ["a", "b"].map((id) => ({ id, name: id, project: "group" }));
  const raw = runs.flatMap(({ id }, i) =>
    ["x", "loss"].map((metric) => ({
      run_id: id,
      metric,
      points: [1, 2].map((step) => ({
        timestamp: 0,
        step,
        offset: step,
        value: metric === "x" ? 10 : step + i,
      })),
    })),
  );
  const settings = resolveChartSettings(
    { ...defaultSettings, projectRanges: { "field:x": { min: 0, max: 12 } } },
    { axis: "field", axisField: "x", groupBy: "project" },
  );
  expect(settings.xMax).toBe(12);
  const { series } = makeMetric({ id: "a", metric: "loss", group: "g", options: {} }, runs, raw, settings);
  expect(series[0].points).toMatchObject([{ globalStep: 10, value: 2.5 }]);
});
it("分页复用、增量与取消", async () => {
  const cursors: number[] = [];
  const queue = new SeriesQueue(async (_, cursor) => {
    cursors.push(cursor);
    return {
      items: [{ timestamp: 0, offset: cursor + 1, step: cursor + 1, value: 1 }],
      nextCursor: cursor < 0 ? 0 : null,
    };
  });
  const r = { source: "a", metric: "x", revision: 1 };
  const signal = new AbortController().signal;
  const cancel = new AbortController();
  const first = queue.read(r, cancel.signal);
  const second = queue.read(r, signal);
  cancel.abort();
  await expect(first).rejects.toThrow();
  expect(await second).toHaveLength(2);
  expect(await queue.read(r, signal)).toHaveLength(3);
  expect(cursors).toEqual([-1, 0, 1]);
});
it("色彩、分桶与表字段", () => {
  expect(runColor("a", "abyssus")).not.toBe(runColor("a", "vallum"));
  expect(quoteCsv("=bad")).toContain("'=");
  expect(readHistogram({ bins: [0, 1, 2], values: [2, 1] })).toMatchObject({ kind: "bins" });
  expect(readHistogram({ bins: [0, 0], values: [1] })).toBeUndefined();
  expect(
    tableComparisonPlot(
      { columns: ["x", "y"], data: [[1, 2]] },
      { name: "m", fields: {}, strings: {}, spec: "wandb/scatter/v1" },
    ),
  ).toMatchObject({ kind: "scatter", points: [{ x: 1, y: 2 }] });
});
