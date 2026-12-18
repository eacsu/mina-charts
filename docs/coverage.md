# Mina W&B 图表能力映射

[来源清单](sources.md) 记录抽取时的提交和工作树文件散列。组件包接收普通数据和回调，宿主拥有请求、鉴权、持久化及分享链接。

| 原有能力和资产 | 当前入口 | 画廊 |
| --- | --- | --- |
| `metric-series`、`charts/data`、`charts/model`、`expression`、`smoothing` | `/core` 中的指标投影、范围、分组、四则表达式、四种平滑、缺值分段 | `#metrics` |
| `series-queue` 和实时数据读取 | `SeriesQueue`、`Dashboard` 的 `queue`、`refresh`、`revision` | 看板示例使用内存数据，分页与取消由单测验证 |
| `charts/panel`、`nearest-curve-marker`、`colors`、`icon`、`tooltip.css`、`export` | `MetricChart`、图例、最近点、16 组深浅序列色、图标、提示框与导出 | `#metrics`、`#palette`、`#board` |
| `run-visual-plots`、`visual-plot-data`、`visual-plot-comparison` | 线、散点、分组柱、直方图、分布比较、混淆矩阵、ROC、PR 和表格映射 | `#line`、`#scatter`、`#bar`、`#histogram`、`#compare`、`#matrix`、`#roc`、`#pr`、`#table` |
| 分类数量与状态分布 | `DistributionChart`、`DistributionTypePicker`、`/core` 中的 `distributionData` | `#distribution-donut`、`#distribution-pie`、`#distribution-bar`、`#distribution-column`、`#distribution-stacked` |
| `run-visual-card` 的模型结构 | `ModelGraph`、连接图、节点表、属性和上下游关系 | `#model` |
| `charts/card`、`dialogs`、`panel-reorder`、`section-*`、工作区布局 | `/dashboard` 中的 `Dashboard`、`DashboardSection`、`ChartPanel`、`ChartSettings`、`ChartAnalysis`、`ChartDefaultsDialog` 和 `ChartDataContext` | `#board` |
| `run-advanced-view`、`uploaded-plot-data` | `/plotly`、`/bokeh`、`readUploadedPlot` | `#plotly`、`#bokeh` |
| `run-local-chart`、`mina__table-line__v1.json` | `/vega` 的 `VegaChart`、`tableLineTemplate` | `#vega` |

## 验证记录

原始计算函数与打包入口使用相同的三组实验。每组包含两个指标和一个横轴字段，每个序列 520 点。横轴选步次、时间戳、自定义字段，分组选无分组或按项目，指标选单指标、多指标、除法表达式。18 种组合分别对照配置、投影和四种平滑输出，另对照五种表格映射及分桶直方图，共 114 次深度比较，结果一致。

`pnpm test` 检查类型和计算，在生产构建的画廊上使用桌面及 390 像素宽度的 Chromium，覆盖各图形、外部格式、主题、图例、矩阵归一化、节点查阅、面板键盘排序、撤销重做、布局恢复、计算面板、全屏切换和三种下载。

本机 Chromium 打开 1440 × 900 的示例看板，空闲观察 10 秒，动画帧间隔第 95 百分位约 16.7 ms。这个测量只描述示例页，不能用来推断大规模实时训练数据的渲染上限。

## 后续集成

数据目录、事件订阅、文件下载授权、报告链接和布局存储仍由应用实现。大模型支持按组折叠、图形查阅与分页表格，详见[专业工作台](workbenches.md)，二维图表不包含三维查看器、分子模型或地图服务。外部图表已验证本地示例，尚未用生产全部历史文件验证。本次没有改动 Mina W&B 的依赖和运行逻辑。
