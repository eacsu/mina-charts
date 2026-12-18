import { lazy, useState, type ComponentType } from "react";
import { Button, Checkbox, Select, Slider, useMinaTheme } from "@eacsu/mina-ui";
import {
  DistributionChart,
  DistributionTypePicker,
  type DistributionKind,
  ColumnTable,
  type ColumnLayout,
  LineChart,
  ScatterChart,
  BarChart,
  MetricChart,
  Histogram,
  ConfusionMatrix,
  ModelGraph,
  ComparisonChart,
  ROCCurve,
  PRCurve,
  TableChart,
  makeMetric,
  defaultSettings,
  runPalette,
  type RawSeries,
  type SmoothingMethod,
} from "@eacsu/mina-charts";
import {
  Dashboard,
  SortableSections,
  type Section,
  type DashboardLayout,
} from "@eacsu/mina-charts/dashboard";

const metrics = [
  "train/loss",
  "val/loss",
  "val/accuracy",
  "train/lr",
  "system/memory",
  "system/step_ms",
  "val/f1",
  "train/accuracy",
];
const runs = [
  { id: "base", name: "基线" },
  { id: "v2", name: "增广训练" },
  { id: "aug", name: "小批次" },
];
const raw: RawSeries[] = runs.flatMap(({ id }, r) =>
  metrics.map((metric, m) => ({
    metric,
    run_id: id,
    points: Array.from({ length: 160 }, (_, i) => {
      const decay = Math.exp(-i / (30 + r * 13));
      const noise =
        Math.sin(i * 13.23 + r) * 0.044 + Math.cos(i * 0.31 + m) * 0.033 + Math.sin(i * 0.71) * 0.019;
      const trend = decay + noise + 0.12 + r * 0.045;
      const value = metric.endsWith("loss")
        ? trend + m * 0.09
        : m === 3
          ? 0.01 * decay
          : m === 4
            ? 8 + r + noise
            : m === 5
              ? 53 + noise * 31 + r
              : 0.94 - trend * 0.48;
      return { step: i, value, timestamp: 1700000000 + i * 3, offset: i };
    }),
  })),
);
const panels = metrics.map((metric, i) => ({
  id: metric,
  group: i < 4 ? "quality" : "efficiency",
  metric,
  options: {},
}));
const initial: DashboardLayout = {
  sections: [
    { id: "quality", title: "训练与验证", columns: 2 },
    { id: "efficiency", title: "资源与性能" },
  ],
  panels,
  defaults: { ...defaultSettings, smoothing: 0.76 },
};
const rows = runs.map((r, index) => ({
  ...r,
  loss: [0.157, 0.123, 0.194][index],
  accuracy: [93.5, 95.4, 91.7][index],
  step: [159, 158, 159][index],
}));
function Columns() {
  const [layout, set] = useState<ColumnLayout>({ order: [], widths: {}, sort: [] });
  return (
    <div className="stack">
      <div>
        <Button onClick={() => set({ order: [], widths: {}, sort: [] })}>重置列</Button>
      </div>
      <ColumnTable
        label="实验运行"
        rows={rows}
        rowKey={(r) => r.id}
        layout={layout}
        onChange={set}
        columns={[
          { id: "name", label: "运行名称", pinned: true, width: 112, value: (r) => r.name },
          { id: "loss", label: "损失", value: (r) => r.loss },
          { id: "accuracy", label: "准确率 (%)", value: (r) => r.accuracy },
          { id: "step", label: "步次", value: (r) => r.step },
        ]}
      />
    </div>
  );
}
function Sections() {
  const [sections, set] = useState<Section[]>([
    { id: "loss", title: "训练损失" },
    { id: "roc", title: "分类表现" },
    { id: "dist", title: "样本分布" },
  ]);
  return (
    <SortableSections sections={sections} onChange={set}>
      {(s) =>
        s.id === "loss" ? (
          <LineChart points={points} />
        ) : s.id === "roc" ? (
          <ROCCurve points={scores} />
        ) : (
          <Histogram value={{ bins: [0, 1, 2, 3], values: [5, 14, 8] }} />
        )
      }
    </SortableSections>
  );
}
function Board() {
  const [layout, set] = useState<DashboardLayout>(() => {
    try {
      return JSON.parse(localStorage.getItem("charts:layout") || "null") ?? initial;
    } catch {
      return initial;
    }
  });
  const [revision, reset] = useState(0);
  return (
    <>
      <Button
        onClick={() => {
          set(initial);
          reset(revision + 1);
          localStorage.removeItem("charts:layout");
        }}
      >
        恢复示例布局
      </Button>
      <Dashboard
        key={revision}
        initial={layout}
        runs={runs}
        metrics={metrics}
        raw={raw}
        onChange={(l) => {
          set(l);
          localStorage.setItem("charts:layout", JSON.stringify(l));
        }}
      />
    </>
  );
}
function Training() {
  const [smoothing, set] = useState(0.78);
  const [method, choose] = useState<SmoothingMethod>("ema");
  const [original, toggle] = useState(true);
  const [log, change] = useState(false);
  const settings = {
    ...defaultSettings,
    smoothing,
    smoothingMethod: method,
    raw: original,
    logarithmic: log,
  };
  return (
    <>
      <div className="controls">
        <Select
          label="平滑方法"
          value={method}
          options={["ema", "time", "average", "gaussian"].map((value, i) => ({
            value,
            label: ["指数移动平均", "时间加权", "移动平均", "高斯平滑"][i],
          }))}
          onValueChange={(s) => choose(s as SmoothingMethod)}
        />
        <label>
          平滑{" "}
          <Slider
            min={0}
            max={1}
            step={0.01}
            value={smoothing}
            onChange={(e) => set(e.currentTarget.valueAsNumber)}
          />
          {smoothing.toFixed(2)}
        </label>
        <label>
          <Checkbox checked={original} onChange={(e) => toggle(e.currentTarget.checked)} />
          原始曲线
        </label>
        <label>
          <Checkbox checked={log} onChange={(e) => change(e.currentTarget.checked)} />
          对数轴
        </label>
      </div>
      <MetricChart
        panel={panels[0]}
        settings={settings}
        metric={makeMetric(panels[0], runs, raw, settings)}
      />
    </>
  );
}
const points = raw
  .filter((s) => s.metric === metrics[0])
  .flatMap((s, i) => s.points.map((p) => ({ x: p.step, y: p.value, group: runs[i].name })));
const scores = runs.flatMap((r, i) =>
  Array.from({ length: 51 }, (_, j) => ({ x: j / 50, y: 1 - (1 - j / 50) ** (4 + i * 2), group: r.name })),
);
const table = {
  columns: ["Actual", "Predicted", "nPredictions"],
  data: ["语音", "音乐", "环境声"].flatMap((x, i) =>
    ["语音", "音乐", "环境声"].map((y, j) => [x, y, i === j ? 90 - 4 * i : 3 + i + j]),
  ),
};
const nodes = ["音频", "卷积", "归一化", "激活", "分类器"].map((name, id) => ({
  id,
  name,
  class_name: ["Input", "Conv1D", "BatchNorm", "ReLU", "Linear"][id],
  output_shape: [1, 64, 128],
  num_parameters: id * 160,
}));
const edges = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [1, 4],
];
const Plotly = lazy(() =>
  import("@eacsu/mina-charts/plotly").then(({ PlotlyChart }) => ({
    default: () => <PlotlyChart href="./plotly.json" />,
  })),
);
const Bokeh = lazy(() => import("./bokeh"));
const Vega = lazy(() =>
  import("@eacsu/mina-charts/vega").then(({ VegaChart, tableLineTemplate }) => ({
    default: () => (
      <VegaChart
        template={tableLineTemplate}
        table={{ columns: ["x", "y"], data: points.slice(0, 160).map((p) => [p.x, p.y]) }}
      />
    ),
  })),
);
function Colors() {
  const { theme } = useMinaTheme();
  return (
    <div className="swatches">
      {runPalette.map((pair) => {
        const color = pair[theme === "abyssus" ? 1 : 0];
        return (
          <div key={color} style={{ background: color }}>
            {color}
          </div>
        );
      })}
    </div>
  );
}
const distributions = [
  ["donut", "环形图", "DonutChart", "在环心查看运行总数，悬停扇区查看状态占比。"],
  ["pie", "饼图", "PieChart", "查看各状态占全部运行的比例。"],
  ["bar", "横向条形图", "HorizontalBarChart", "按条形长度比较运行数量，最长一条代表最大值。"],
  ["column", "纵向柱状图", "ColumnChart", "从同一零基线比较各类运行的数量。"],
  ["stacked", "百分比堆叠条形图", "PercentStackedBarChart", "在一条横条中展示全部运行的状态构成。"],
] as const;
const counts = [
  { id: "finished", label: "已完成", value: 64, color: "light-dark(#08774a, #62db9f)" },
  { id: "running", label: "运行中", value: 14, color: "light-dark(#1d4ed8, #82aaff)" },
  { id: "waiting", label: "等待启动", value: 6, color: "light-dark(#9b5018, #efb46f)" },
  { id: "failed", label: "已失败", value: 3, color: "light-dark(#aa2630, #ff898e)" },
  { id: "unknown", label: "状态未知", value: 0 },
];

function DistributionDemo({ kind }: { kind: DistributionKind }) {
  const [selected, setSelected] = useState("");
  const [empty, setEmpty] = useState(false);
  return (
    <div className="stack">
      <div className="controls distribution-controls">
        <DistributionTypePicker value={kind} onChange={(next) => { location.hash = "distribution-" + next; }} />
        <label><Checkbox checked={empty} onChange={() => { setEmpty(!empty); setSelected(""); }} />空数据</label>
      </div>
      <DistributionChart kind={kind} data={empty ? [] : counts} label="运行状态" totalLabel="运行总数"
        onSelect={(item) => setSelected(item.label + " · " + item.value + " 次运行")} />
      <output className="distribution-choice">{empty ? "" : selected || "点击图形或图例选择状态"}</output>
    </div>
  );
}

function page(
  id: string,
  section: string,
  group: string,
  title: string,
  description: string,
  Demo: ComponentType,
  component: string,
  props: string,
  entry = "",
) {
  return {
    id,
    section,
    group,
    component,
    title,
    description,
    Demo,
    code:
      "import { " +
      component +
      " } from '@eacsu/mina-charts" +
      entry +
      "'\nimport '@eacsu/mina-charts/styles.css'\n\n" +
      (component === "runPalette"
        ? "const [light, dark] = runPalette[0]"
        : "<" + component + " " + props + " />"),
  };
}
export const entries = [
  page(
    "metrics",
    "图表",
    "训练分析",
    "训练曲线",
    "比较三组实验的损失变化。悬停图例突出一条曲线，横向拖动放大区间，单击恢复。",
    Training,
    "MetricChart",
    "panel={panel} metric={metric} settings={settings}",
  ),
  page(
    "line",
    "图表",
    "基础图表",
    "折线图",
    "横轴为训练步次，纵轴为损失。",
    () => <LineChart points={points} xLabel="Step" />,
    "LineChart",
    "points={[{ x: 0, y: 1 }, { x: 1, y: 0.6 }]}",
  ),
  page(
    "scatter",
    "图表",
    "基础图表",
    "散点图",
    "对比不同实验在各步次上的观测值。",
    () => <ScatterChart points={points} />,
    "ScatterChart",
    "points={points}",
  ),
  page(
    "bar",
    "图表",
    "基础图表",
    "分组柱状图",
    "按类别对比基线和增广训练的识别准确率。",
    () => (
      <BarChart
        points={["语音", "音乐", "环境声", "静音"].flatMap((x, i) =>
          runs.slice(0, 2).map((r, j) => ({ x, y: 82 - i * 5 + 6 * j, group: r.name })),
        )}
      />
    ),
    "BarChart",
    "points={points}",
  ),
  ...distributions.map(([kind, title, component, description]) =>
    page("distribution-" + kind, "图表", "分类分布", title, description,
      () => <DistributionDemo kind={kind} />, component,
      'label="运行状态" totalLabel="运行总数" data={[\n' +
      counts.slice(0, 4).map((item) => "  " + JSON.stringify(item) + ",").join("\n") +
      '\n]} onSelect={item => console.log(item.id)}',
    ),
  ),
  page(
    "histogram",
    "统计与评估",
    "数据分布",
    "直方图",
    "按区间统计样本数。",
    () => (
      <Histogram value={{ bins: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], values: [2, 8, 18, 29, 35, 27, 16, 7, 2] }} />
    ),
    "Histogram",
    "value={{ bins: [0, 1, 2], values: [8, 12] }}",
  ),
  page(
    "compare",
    "统计与评估",
    "数据分布",
    "分布比较",
    "将多组原始观测值按同一组边界分桶。",
    () => (
      <ComparisonChart
        runs={runs.map((r, i) => ({
          ...r,
          step: 159,
          plot: {
            kind: "histogram",
            xLabel: "损失",
            values: raw[i * metrics.length].points.map((p) => p.value),
          },
        }))}
      />
    ),
    "ComparisonChart",
    "runs={runs}",
  ),
  page(
    "matrix",
    "统计与评估",
    "分类评估",
    "混淆矩阵",
    "切换计数和百分比，检查每类样本的误判去向。",
    () => <ConfusionMatrix table={table} />,
    "ConfusionMatrix",
    "table={table}",
  ),
  page(
    "roc",
    "统计与评估",
    "分类评估",
    "ROC 曲线",
    "比较不同分类阈值下的真阳性率与假阳性率。",
    () => <ROCCurve points={scores} />,
    "ROCCurve",
    "points={scores}",
  ),
  page(
    "pr",
    "统计与评估",
    "分类评估",
    "PR 曲线",
    "对比召回率与精确率。",
    () => <PRCurve points={scores.map((p) => ({ ...p, y: 1 - (1 - p.y) * 0.65, x: 1 - p.x }))} />,
    "PRCurve",
    "points={scores}",
  ),
  page(
    "columns",
    "数据与集成",
    "表格",
    "可拖动数据列",
    "拖动列名前的手柄调整顺序，拖动分隔线改变宽度。点击列名排序，按住 Shift 可多列排序。",
    Columns,
    "ColumnTable",
    'label="实验运行" rows={rows} columns={columns} rowKey={row => row.id}',
  ),
  page(
    "table",
    "数据与集成",
    "表格",
    "表格绘图",
    "将数据列映射到横轴、纵轴和序列。",
    () => (
      <TableChart
        table={{ columns: ["x", "y"], data: points.slice(0, 160).map((p) => [p.x, p.y]) }}
        definition={{ name: "训练损失", spec: "wandb/line/v1", strings: {}, fields: {} }}
      />
    ),
    "TableChart",
    "table={table} definition={definition}",
  ),
  page(
    "model",
    "统计与评估",
    "模型分析",
    "模型结构",
    "选择节点，查阅属性和上下游连接。",
    () => <ModelGraph nodes={nodes} edges={edges} />,
    "ModelGraph",
    "nodes={nodes} edges={edges}",
  ),
  page(
    "plotly",
    "数据与集成",
    "外部格式",
    "Plotly",
    "使用 Plotly JSON 查看验证曲线。",
    Plotly,
    "PlotlyChart",
    'href="./plotly.json"',
    "/plotly",
  ),
  page(
    "bokeh",
    "数据与集成",
    "外部格式",
    "Bokeh",
    "在独立沙箱中载入 Bokeh 3.9 文档。",
    Bokeh,
    "BokehChart",
    'href="./bokeh.json" runtime={runtime}',
    "/bokeh",
  ),
  page(
    "vega",
    "数据与集成",
    "外部格式",
    "Vega-Lite",
    "给本地模板传入二维表格。",
    Vega,
    "VegaChart",
    "template={tableLineTemplate} table={table}",
    "/vega",
  ),
  page(
    "palette",
    "图表",
    "视觉资源",
    "序列色板",
    "稳定映射到同一组深浅色，切换主题查看对应颜色。",
    Colors,
    "runPalette",
    "",
  ),
  page(
    "board",
    "工作台",
    "实验管理",
    "实验比较看板",
    "在曲线上横向拖动放大，单击恢复。拖动六点手柄移动面板，拖动栏目标题移动整栏。将面板拖到其他分区标题上即可移入，松手后保存布局。",
    Board,
    "Dashboard",
    "initial={layout} runs={runs} metrics={metrics} raw={raw}",
    "/dashboard",
  ),
  page(
    "sections",
    "工作台",
    "实验管理",
    "可拖动栏目",
    "拖动标题或手柄时，相邻栏目会滑开让位。单击标题折叠，按 Esc 取消拖动，聚焦手柄后可用上下方向键排序。",
    Sections,
    "SortableSections",
    "sections={sections} onChange={setSections} children={renderSection}",
    "/dashboard",
  ),
];
