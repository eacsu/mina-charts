# Mina Charts

面向实验分析、数据科学和工程调度的 React 可视化组件库。提供统计图表、关系图、版本历史、时间轴、甘特图和分析工作台。

- [按入口查看 API 与用法](packages/charts/README.md)
- [专业工作台与性能验证](docs/workbenches.md) · [数据集版本浏览](http://localhost:5176/#explorer) · [训练管线](http://localhost:5176/#pipeline) · [GPU 集群](http://localhost:5176/#gpu) · [Agent 联动](http://localhost:5176/#agents) · [项目计划](http://localhost:5176/#project) · [Mermaid 编辑器](http://localhost:5176/#mermaid-lab)
- [能力映射和回归验证](docs/coverage.md) · [提取时的文件基准](docs/sources.md)
- [训练曲线](http://localhost:5176/#metrics) · [分类分布](http://localhost:5176/#distribution-donut) · [模型结构](http://localhost:5176/#model) · [实验比较看板](http://localhost:5176/#board)

## 开发

使用 Node.js 22.12+ 和 pnpm 10。首次安装后启动画廊。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

| 命令 | 作用 |
| --- | --- |
| `pnpm build` | 构建 ESM、类型声明和私有画廊 |
| `pnpm preview` | 在 4176 预览画廊产物 |
| `pnpm exec playwright install chromium` | 初次准备浏览器测试环境 |
| `pnpm test` | 构建、类型契约、单测、桌面与窄屏 Chromium 测试 |
| `pnpm pack:ui` | 在 `artifacts` 生成本地安装包 |

`packages/charts` 为独立发布单元，宿主提供 React 19 和 React DOM 19。`apps/showcase` 是私有应用，使用 Mina UI 和合成实验数据。只有外部格式示例会加载对应渲染器。实验看板的全局设置和面板设置复用 Mina UI 0.4.0，接入方式见[组件包说明](packages/charts/README.md#实验看板)。

## 发布到 npm

推送到 `main` 时，GitHub Actions 自动运行 **Publish to npm**。如果当前版本已在 npm 发布，工作流会跳过发布。流程使用锁文件安装依赖，构建并打包 `@eacsu/mina-charts`，按包版本选择 npm 标签。预发布版本使用 `alpha`，正式版本使用 `latest`。

npm 的 [Trusted Publisher](https://docs.npmjs.com/trusted-publishers/) 对应 `eacsu/mina-charts` 的 `publish-npm.yml`。发布新版本时，请更新包版本并确认 `packages/charts/package.json` 的仓库地址与运行工作流的仓库一致。
