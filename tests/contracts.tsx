import {
  LineChart,
  MetricChart,
  ChartLegend,
  ChartTooltip,
  defaultSettings,
  ModelGraph,
} from "@eacsu/mina-charts";
import { Dashboard } from "@eacsu/mina-charts/dashboard";
import { smoothSegment } from "@eacsu/mina-charts/core";
import { PlotlyChart } from "@eacsu/mina-charts/plotly";
import { BokehChart } from "@eacsu/mina-charts/bokeh";
import { VegaChart } from "@eacsu/mina-charts/vega";
const chart = <LineChart points={[{ x: 5, y: 1 }]} />;
const board = <Dashboard initial={{ sections: [], panels: [] }} runs={[]} metrics={[]} raw={[]} />;
// @ts-expect-error 非数值纵坐标
const invalid = <LineChart points={[{ x: 5, y: "2" }]} />;
