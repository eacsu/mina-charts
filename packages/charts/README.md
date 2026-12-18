# @eacsu/mina-charts

适用于 React 19 的统计图、实验看板、关系图、版本工作台和时间可视化组件。提供 ESM、TypeScript 声明及独立样式表。未发布时可以通过 `pnpm add /本地路径/eacsu-mina-charts-0.3.0-alpha.2.tgz` 安装。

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
- `TableChart` 使用 `table={{ columns, data }}` 与字段映射 `definition={{ name, spec, fields, strings }}` 绘图。`ModelGraph` 使用含 `id` 的节点数组及 `[from, to]` 边数组。支持结构图、局部查看和属性表。大型模型可按模块折叠。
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

安装 Mina UI 0.4.0-alpha.2，并在宿主的 `ThemeProvider` 内渲染看板或独立的 `ChartSettings`。看板对话框沿用宿主主题和浮层样式，全屏查看时也可打开面板设置。面板设置在宽屏并排显示预览与参数，手机端全屏并上下排列。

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

## 专业可视化入口

宿主使用 React 19。先安装本地打包产物与界面依赖，在应用入口一次性引入两份样式。将图表放在 Mina UI 的 `ThemeProvider` 内即可跟随苍渊和白垣主题。

```bash
pnpm add react@19 react-dom@19 @eacsu/mina-ui@0.4.0-alpha.2 ./artifacts/eacsu-mina-charts-0.3.0-alpha.2.tgz
```

```tsx
import "@eacsu/mina-ui/styles.css"
import "@eacsu/mina-charts/styles.css"
import { ThemeProvider } from "@eacsu/mina-ui"
import { VersionExplorer } from "@eacsu/mina-charts/versions"

export function History() {
  return (
    <ThemeProvider>
      <VersionExplorer
        currentId="v2"
        versions={[
          { id: "v2", title: "人工复核", branches: ["main"], parentIds: ["v1"] },
          { id: "v1", title: "导入音频", parentIds: [] },
        ]}
        loadChanges={async (id, baseId, signal) => {
          signal.throwIfAborted()
          return id === "v2" && baseId !== "v2"
            ? [{ path: "review.json", kind: "added", size: 512 }]
            : []
        }}
        loadSnapshot={async (id, { path, query }, signal) => {
          signal.throwIfAborted()
          return { entries: id === "v2" && !path && "review.json".includes(query)
            ? [{ path: "review.json", type: "file", size: 512 }] : [] }
        }}
        renderPreview={(file, id) => <p>{id} · {file.path}</p>}
      />
    </ThemeProvider>
  )
}
```

### 版本演进

`/versions` 提供 `VersionGraph`、`VersionHistory`、`VersionDetails`、`FileChanges` 和 `VersionExplorer`。版本须有唯一的字符串 `id` 与 `title`，按后代在前、祖先在后的顺序传入。可选 `timestamp` 为 Unix 毫秒。可通过 `data` 携带业务字段。

- 省略 `parentIds` 表示未知，空数组表示已确认根版本。只有时间信息时使用 `VersionHistory`。待加载的父版本显示虚线。重复标识和指向前面行的错误关系会给出提示。
- `currentId` 标记当前使用的版本。`selectedId` 与 `onSelect(id)` 控制选中。历史区域聚焦后可用上下键、Home、End。搜索后按 Enter 循环定位。分页由 `onLoadMore` 触发，宿主追加 `versions` 并管理 `loading`、`error`、`onRetry`。
- `columns` 使用 `TableColumn<VersionNode<T>>`。通过 `layout` 与 `onLayoutChange` 保存列宽和顺序，历史行顺序保持不变。`menuItems` 和 `renderActions` 扩展菜单与行操作。
- `loadDetails(id, signal)` 补充详情。需要绘制新发现的父子关系时，同步更新宿主的 `versions`。`renderDetails` 可替换详情视图。
- `loadChanges(id, baseId, signal)` 的基准为空时读当前提交的变化。比较时返回从基准版本到选中版本的真实变更，不能用两份目录的更新时间推测。文件状态为 `added`、`modified`、`deleted` 或 `renamed`，支持旧路径、字节大小和增删行数。
- `loadSnapshot(id, {path, query, cursor}, signal)` 返回当前目录的 `entries`、可选总数和下一页游标。路径相对根目录，根路径为空字符串。版本切换、输入变化和卸载会取消旧请求。`onOpenFile` 和 `renderPreview` 接收文件、版本和可选比较基准。文件内容与访问权限由宿主提供。
- 工作台 `height` 默认 630px。拖动分隔线或聚焦后按方向键调整面板。窄屏切换到单独的详情视图。

### 关系图

```tsx
import { DagGraph, Flowchart, TreeGraph, ModelGraph } from "@eacsu/mina-charts/graph"

const nodes = [
  { id: "train", label: "训练", group: "实验", status: "运行中", progress: 0.6 },
  { id: "eval", label: "验证", status: "等待" },
]
const edges = [{ source: "train", target: "eval", label: "检查点" }]

export function Relations() {
  return <>
    <DagGraph nodes={nodes} edges={edges} onSelect={node => console.log(node.id)} />
    <Flowchart nodes={nodes} edges={edges} direction="TB" onNodeMove={console.log} />
    <TreeGraph nodes={[{id:"data",label:"语料"}, {id:"train",parentId:"data",label:"训练集"}]} />
    <ModelGraph nodes={[{id:"x",name:"输入"},{id:"y",class_name:"Linear"}]} edges={[["x","y"]]} />
  </>
}
```

- `Flowchart` 允许回路。节点的 `kind` 可取 `start`、`end`、`task`、`decision`、`io`。边允许指定端口和标签。`DagGraph` 额外提供循环依赖提示。`analyzeGraph` 返回节点索引、上下游、拓扑顺序和错误。
- `direction` 支持 `LR`、`TB`。单击选中，按 Shift 多选。用 `selectedIds` 和 `onSelectionChange` 联动其他视图。用 `collapsedGroups` 和 `onCollapsedChange` 管理组。搜索可展开目标组。`focusId` 用于外部定位。
- 节点宽度依据标签测量。自定义内容通过 `renderNode` 和 `renderDetails` 提供，复杂内容请在节点上明确指定 `width` 与 `height`。指定 `position` 可覆盖位置，或通过 `layout` 返回包含节点框、分组框和路径的 `Layout`。自动布局会考虑障碍，手动移动后的相邻连线使用简化折线。
- `GraphViewport` 接受内容尺寸、工具栏和渲染函数，传回当前可视矩形与缩放倍数。拖动空白平移，支持双指缩放、方向键、加减键和 Home。SVG 导出包含结构及基础标签，自定义 React 内容不会序列化。
- `TreeGraph` 使用单根、无环的扁平节点数组。通过 `collapsedIds`、`onCollapse` 管理折叠。`hasChildren` 配合 `loadChildren(node, signal)` 按需取子集。搜索覆盖已加载节点。切换到另一棵树时为组件设置新的 React key。
- `ModelGraph` 兼容原来的节点和二元边数组。支持 `group` 或 `module`，超过 100 个节点默认折叠，无分组时按输入顺序每 32 层分组。属性表每页 100 行。建议大型模型从 `/graph` 引入，布局规模超过 60 个可见节点时使用独立工作线程。根入口保留旧调用方式，按需在主线程计算布局。

### 时间轴与甘特图

```tsx
import { useState } from "react"
import { Timeline, Gantt, type TimeViewport } from "@eacsu/mina-charts/time"

export function Schedule() {
  const [viewport, setViewport] = useState<TimeViewport>({start:0, end:6000})
  const [selectedId, onSelect] = useState("a")
  const shared = { viewport, onViewportChange:setViewport, selectedId, onSelect }
  return <>
    <Timeline {...shared} items={[
      {id:"a", trackId:"GPU 0", label:"训练", start:200, end:4000},
      {id:"b", trackId:"GPU 0", label:"导出", start:4500},
    ]} />
    <Gantt {...shared} mode="relative" showCriticalPath tasks={[
      {id:"a", label:"训练", owner:"林越", start:200, end:4000, progress:0.7},
      {id:"b", label:"导出", start:4500, milestone:true, dependsOn:["a"]},
    ]} />
  </>
}
```

时间均为数值毫秒，区间结束点必须大于等于开始点。`mode` 可选 `relative`、`local` 和 `utc`。时间轴默认相对时间，甘特图默认本地时间。轨道和项目均支持父级 `parentId`，每个任务应具有唯一 id。

- 通过 `viewport`、`onViewportChange` 同步时间范围，非受控模式可用 `defaultViewport`。空白区域拖动平移，Shift 拖动或打开框选按钮后选择区间并放大，`onRangeSelect` 接收所选区间。点击适应全部恢复。`now` 可为时间戳或 true，`markers` 指定额外标记。
- `items` 使用 `trackId` 对应轨道。省略结束时间绘制事件点。重叠区间自动分轨。自定义显示使用 `renderTrack`、`renderItem`、`renderDetails`。
- 工程模式使用 `tasks`。传入 `planned` 展示计划基线，`progress` 取 0 到 1。前置任务通过 `dependsOn` 指定。关键路径按依赖链持续时间计算，汇总条和里程碑不增加工期。可用 `critical` 显式指定，暂不计算工作日历和资源约束。
- 资源模式使用 `variant="resource"`、`resources` 和任务的 `trackId`。多次重试使用不同任务标识。`phases` 中每项提供开始、结束和阶段标签。大数据下建议保持数组引用稳定，减少重排。

### Mermaid

独立安装 `pnpm add mermaid@13`。使用 Vite 时为此入口配置 `worker: { format: "es" }`，允许 Mermaid 在工作线程中按需加载图形模块。宿主需要允许同源模块 Worker 和 `blob:` 图片。

```tsx
import { MermaidRenderer } from "@eacsu/mina-charts/mermaid"

export function DocumentGraph() {
  return <MermaidRenderer source={"flowchart LR\n A[导入] --> B[校验]"} onError={console.warn} />
}
```

组件会跟随主题重绘。默认最多 50,000 个源码字符、8,000,000 个输出字符，默认渲染超时 12 秒，支持 `timeoutMs` 和自定义 `createWorker`。预览与下载使用同一份清理后的 SVG。禁用外链、初始化指令和自定义样式等高风险语法。语法不完整、资源缺失或渲染超时会提示重试。未安装可选依赖时请勿将这个入口编入应用，构建工具可能在运行前就报告缺少模块。

## 按日趋势与表头统计

`TimeSeriesChart` 接收可读名称 `label`、按日期排列的 ISO 日历日期数组 `dates` 和按相同顺序对齐的 `series={[{ label: "下载", values: [3, 0, null] }]}`。零值与缺失值分开显示。用 `formatTick` 和 `formatValue` 定制刻度及数值，计数使用 `integers`，在有固定高度的容器内用 `compact` 隐去坐标和图例。

`CompactBars` 用 `data` 接收带 id、label、value 的分类，`Histogram compact` 沿用 bins 和 values。通过 `--mc-bars-height` 设置高度。横向条形图可用 `population` 指定包含缺失值的完整统计范围。

## 嵌入版本历史

`VersionGraph` 和 `VersionHistory` 可用 `toolbarStart` 插入版本选择器、用 `viewportRef` 访问滚动区。标题需要链接时提供 `renderTitle`，操作列由 `actionWidth` 与 `actionLabel` 定制。窄屏向 `VersionHistory` 传 `renderHistoryRow`，改用随文档滚动的紧凑列表。两种视图均支持搜索、键盘定位和追加加载。
