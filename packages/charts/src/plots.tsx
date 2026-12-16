import { TableChart } from "./run-visual-plots.js";
import { ComparisonChart } from "./comparison.js";
import type { ComparisonPoint } from "./visual-plot-data.js";
export interface PlotProps {
  points: Array<Omit<ComparisonPoint, "group"> & { group?: string }>;
  xLabel?: string;
  yLabel?: string;
}
function Plot({ points, xLabel = "", yLabel = "", kind }: PlotProps & { kind: "line" | "bar" | "scatter" }) {
  const data = points.map(({ x, y, group = "" }) => [x, y, group]);
  if (kind === "bar" && points.some((p) => p.group)) {
    const groups = [...new Set(points.map((p) => p.group ?? ""))];
    return (
      <ComparisonChart
        runs={groups.map((name) => ({
          id: name,
          name,
          step: 0,
          plot: {
            kind,
            xLabel,
            yLabel,
            signature: "bar",
            points: points.filter((p) => (p.group ?? "") === name).map((p) => ({ ...p, group: name })),
          },
        }))}
      />
    );
  }
  return (
    <TableChart
      table={{ columns: ["x", "y", "series"], data }}
      definition={{
        name: kind,
        spec: "charts/" + kind + "/v1",
        fields: { x: "x", y: "y", stroke: "series" },
        strings: { "x-axis-title": xLabel, "y-axis-title": yLabel },
      }}
    />
  );
}
export function LineChart(props: PlotProps) {
  return <Plot {...props} kind="line" />;
}
export function BarChart(props: PlotProps) {
  return <Plot {...props} kind="bar" />;
}
export function ScatterChart(props: PlotProps) {
  return <Plot {...props} kind="scatter" />;
}
export function ROCCurve(props: PlotProps) {
  return <LineChart xLabel="假阳性率" yLabel="真阳性率" {...props} />;
}
export function PRCurve(props: PlotProps) {
  return <LineChart xLabel="召回率" yLabel="精确率" {...props} />;
}
