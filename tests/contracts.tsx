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

import { Flowchart, DagGraph, TreeGraph } from "@eacsu/mina-charts/graph";
import { VersionExplorer, VersionGraph } from "@eacsu/mina-charts/versions";
import { Timeline, Gantt } from "@eacsu/mina-charts/time";
import { MermaidRenderer } from "@eacsu/mina-charts/mermaid";
const nodes = [{ id: "a", label: "训练", data: { loss: 0.4 } }];
const versions = [{ id: "v1", title: "导入", parentIds: [] }];
const workbenches = <>
  <Flowchart nodes={nodes} edges={[]} onSelect={node=>node.data?.loss} />
  <DagGraph nodes={nodes} edges={[]} renderNode={node=>node.data?.loss} />
  <TreeGraph nodes={nodes} loadChildren={async()=>[]} />
  <VersionGraph versions={versions} />
  <VersionExplorer versions={versions} loadSnapshot={async()=>({entries:[{path:"data",type:"directory"}]})}/>
  <Timeline items={[{id:"task",trackId:"GPU",start:0}]} />
  <Gantt tasks={[{id:"task",start:10,end:100}]} />
  <MermaidRenderer source="flowchart LR; A-->B"/>
</>;
// @ts-expect-error 时间输入只接收毫秒数值
const invalidTime=<Timeline items={[{ id:"x",trackId:"y",start:"15:20" }]} />;
