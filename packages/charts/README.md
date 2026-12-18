# @eacsu/mina-charts

适用于 React 19 的二维图表、实验看板和模型图。提供 ESM、TypeScript 声明及独立样式表。未发布时可以通过 `pnpm add /本地路径/eacsu-mina-charts-0.2.0-alpha.3.tgz` 安装。

## 基本绘图

```tsx
import { LineChart } from "@eacsu/mina-charts"
import "@eacsu/mina-charts/styles.css"

export function Trend() {
  return <LineChart xLabel="步次" yLabel="损失" points={[
    { x: 0, y: 1.2, group: "基线" },
    { x: 1, y: 0.9, group: "基线" },
  ]} />
}
```

- `LineChart`、`ScatterChart`、`ROCCurve` 和 `PRCurve` 接收数值坐标。`BarChart` 还支持类别横轴。可用 `group` 区分序列。ROC 和 PR 接收计算好的曲线点。
- `Histogram` 接收 `value={{ bins: [0, 1, 2], values: [5, 8] }}`。`ComparisonChart` 可以比较同轴曲线、分类柱和分布。`ConfusionMatrix` 接收包含实际类别、预测类别和计数的表格，并支持行归一化。
- `TableChart` 使用 `table={{ columns, data }}` 与字段映射 `definition={{ name, spec, fields, strings }}` 绘图。`ModelGraph` 使用含 `id` 的节点数组及 `[from, to]` 边数组。40 个以内的节点显示连接图，较大模型提供节点表和上下游查阅。
- `MetricChart` 使用 `panel`、`settings`、`metric` 显示训练曲线。配套导出 `ChartLegend`、`ChartTooltip`、`NearestCurveMarker`、`VisualIcon`、`runPalette`、`runColor` 和 `exportChart`。
- 样式表只需引入一次。将 `color-scheme` 设为 `light` 或 `dark`，按需覆盖 `--mc-height`、`--mc-surface`、`--mc-text-primary`、`--mc-text-secondary`、`--mc-border`、`--mc-border-strong` 和 `--mc-accent-strong`。默认绘图区高 280 px。

## 分类分布

`DistributionChart` 接收一组分类及数量，通过 `kind` 切换图形。只用一种图形时，可以直接用表中的组件，省略 `kind`。

| kind | 组件 | 读图方式 |
| --- | --- | --- |
| `donut` | `DonutChart` | 环心显示总量，扇区表示占比 |
| `pie` | `PieChart` | 饼图以整圆表示总量 |
| `bar` | `HorizontalBarChart` | 横向条形按最大值缩放 |
| `column` | `ColumnChart` | 纵向柱子共用零基线 |
| `stacked` | `PercentStackedBarChart` | 一条横条的各段合计 100% |

```tsx
import { useState } from "react"
import { DistributionChart, DistributionTypePicker, type DistributionKind } from "@eacsu/mina-charts"
import "@eacsu/mina-charts/styles.css"

const data = [
  { id: "finished", label: "已完成", value: 84, color: "light-dark(#08774a, #62db9f)" },
  { id: "failed", label: "已失败", value: 3, color: "light-dark(#aa2630, #ff898e)" },
]
export function RunStats({ filter }: { filter: (status: string) => void }) {
  const [kind, setKind] = useState<DistributionKind>("donut")
  return <>
    <DistributionTypePicker value={kind} kinds={["donut", "stacked", "bar"]} onChange={setKind} />
    <DistributionChart label="运行状态" totalLabel="运行总数" kind={kind}
      data={data} onSelect={item => filter(item.id)} />
  </>
}
```

每项需要唯一的 `id`、名称 `label` 和数量 `value`，可用 `color` 指定 CSS 颜色。默认按输入顺序取深浅主题色。只统计有限正数，零值隐藏，无可展示项时显示 `emptyText`。分组或带负值的柱状图可继续使用 `BarChart points={...}`。

`formatValue` 格式化数量和总计，`formatPercent` 接收 0 到 1 的占比。点击图形或图例、聚焦图例后按 Enter 或空格均可触发 `onSelect`。覆盖 `--mc-diameter` 调整圆图直径，`--mc-height` 调整柱状图高度。只使用计算时可以从 `/core` 导入 `distributionData(data)`，返回总计和各项占比、起止位置、相对最大值的比例。

## 实验看板

安装 Mina UI 0.3.0，并在宿主的 `ThemeProvider` 内渲染看板或独立的 `ChartSettings`。看板对话框沿用宿主主题和浮层样式，全屏查看时也可打开面板设置。面板设置在宽屏并排显示预览与参数，手机端全屏并上下排列。

```tsx
import { Dashboard, type DashboardLayout } from "@eacsu/mina-charts/dashboard"
import { ThemeProvider } from "@eacsu/mina-ui"
import "@eacsu/mina-ui/styles.css"
import type { RawSeries } from "@eacsu/mina-charts/core"
import "@eacsu/mina-charts/styles.css"

const initial: DashboardLayout = {
  sections: [{ id: "train", title: "训练", columns: 2 }],
  panels: [{ id: "p1", group: "train", metric: "loss", options: { smoothing: 0.6 } }],
}
const raw: RawSeries[] = [{
  run_id: "base", metric: "loss",
  points: [1.2, 0.85, 0.58].map((value, step) =>
    ({ step, value, offset: step, timestamp: 1700000000 + step })),
}]
export function Board() {
  return <ThemeProvider><Dashboard initial={initial} metrics={["loss"]}
    runs={[{ id: "base", name: "基线" }]} raw={raw}
    onChange={layout => localStorage.setItem("layout", JSON.stringify(layout))} /></ThemeProvider>
}
```

`initial` 在挂载时读取。通过 `onChange` 持久化布局，切换数据集时更新 React 的 `key`。支持面板与分区排序、置顶、折叠、分页、搜索、撤销重做、全屏、曲线分析及 CSV、SVG、PNG 导出。`renderPanel(panel, fullscreen)` 可嵌入统计图或宿主组件，返回空值时使用指标面板。`onAction` 用于宿主链接和分享操作。

在训练曲线、实验看板或折线图的绘图区内，用鼠标横向拖动至少 5px 并选中至少两个不同的横坐标，即可放大当前图表。可连续框选，按 Esc 取消本次框选。单击绘图区或点击“重置缩放”恢复原始范围。缩放不写入看板配置，平滑计算仍使用完整数据。

面板只能通过左上角的六点手柄拖动。整栏可通过栏目标题或手柄拖动。触屏在绘图区保留页面滚动。拖动时相邻项会实时让位，反向拖动可还原位置。松手后才写入布局，整个拖动只需撤销一次。跨栏时可插到卡片前后，放到目标栏目标题上则追加到末尾。拖到滚动区域上下边缘会自动滚动。松手前按 Esc 可取消。聚焦手柄后可用方向键重排。

`/core` 提供无界面计算和 `SeriesQueue`。`RawSeries` 中的 `timestamp` 使用秒，投影后 `MetricPoint.timestamp` 使用毫秒。`step` 表示数据步次，`offset` 为递增的读取位置。`resolveChartSettings` 解析全局与面板配置，`makeMetric` 处理多实验、分组、表达式与自定义横轴，`metricChart` 生成绘图行和线段。表达式支持 `metric("train/loss") - metric("val/loss")` 等四则运算，空值和除零按缺失处理。

增量模式下传入 `queue` 并省略 `raw`。在数据集生命周期内复用同一个队列。加载函数接收 `{source, metric, revision}`、游标、`AbortSignal`，返回 `{items, nextCursor}`。首次游标为 −1，后续返回该位置之后的数据，末页返回 `null`。追加后更新 `refresh`，历史发生改写时递增 `revision`。队列并发上限为 3，默认缓存预算为 30 万个点。

## 可选渲染器

按所需格式安装相应的同级依赖，使用独立子路径。主入口和看板都不加载这些运行时。

| 入口 | 依赖 | 输入 |
| --- | --- | --- |
| `/plotly` | `plotly.js-dist-min@4.3.1` | `<PlotlyChart href="./plotly.json" />` |
| `/bokeh` | `@bokeh/bokehjs@3.9.2` | `<BokehChart href="./bokeh.json" runtime={runtime} />` |
| `/vega` | `vega-embed@7.4.0`、`vega@6.4.0`、`vega-lite@6.5.0` | `<VegaChart template={tableLineTemplate} table={table} />` |

Bokeh 使用沙箱 iframe，传入独立文档 JSON 与本地运行时源码。使用 Vite 时可在懒加载的示例模块中引入 `import runtime from "@bokeh/bokehjs/build/js/bokeh.min.js?raw"`。Vega-Lite 的 `template` 是返回本地模板的异步函数。由宿主选择可信的数据来源、模板和运行时。

## 可拖动栏目与数据列

从 `@eacsu/mina-charts/dashboard` 导入 `SortableSections`。传入 `sections`、`onChange` 和渲染栏目内容的子函数。每项提供唯一的 `id` 和 `title`，可选 `pinned`、`collapsed`、`count`。拖动标题或手柄可移动整栏，单击标题可折叠。聚焦手柄后可按上下方向键排序。自定义布局可直接使用 `useSectionReorder` 和 `moveSection`。

从主入口导入 `ColumnTable`。传入 `label`、`rows`、`rowKey` 和 `columns`。每列提供 `id`、`label` 和取值函数 `value`，可选 `render`、`width` 和 `pinned`。拖动手柄移动列，拖动分隔线调宽，左右方向键也可操作。点击表头排序，按住 Shift 组合多个排序字段。需要持久化时通过 `layout` 和 `onChange` 管理列顺序、列宽和排序条件。
