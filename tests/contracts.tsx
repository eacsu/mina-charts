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

import {
  DistributionChart, DistributionTypePicker, DonutChart, PieChart, HorizontalBarChart,
  ColumnChart, PercentStackedBarChart, type DistributionItem,
} from "@eacsu/mina-charts";
const data: readonly DistributionItem[] = [{ id: "ok", label: "成功", value: 2 }];
const views = [DonutChart, PieChart, HorizontalBarChart, ColumnChart, PercentStackedBarChart]
  .map((View) => <View label="统计" data={data} onSelect={(item) => item.id} />);
const switcher = <DistributionTypePicker value="bar" kinds={["bar", "stacked"]} onChange={() => {}} />;
// @ts-expect-error 分类分布只支持指定的图表类型
const invalidDistribution = <DistributionChart label="统计" kind="line" data={data} />;
