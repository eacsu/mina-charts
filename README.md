# Mina Charts

面向实验分析和数据科学的 React 图表库。可以单独使用数据处理函数、二维图表、模型结构图，也可以用交互看板组织比较与分析。

- [按入口查看 API 与用法](packages/charts/README.md)
- [能力映射和回归验证](docs/coverage.md) · [提取时的文件基准](docs/sources.md)
- [训练曲线](http://localhost:5176/#metrics) · [模型结构](http://localhost:5176/#model) · [实验比较看板](http://localhost:5176/#board)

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
| `pnpm pack:lib` | 在 `artifacts` 生成本地安装包 |

`packages/charts` 为独立发布单元，宿主提供 React 19 和 React DOM 19。`apps/showcase` 是私有应用，使用 Mina UI 和合成实验数据。只有外部格式示例会加载对应渲染器。实验看板的全局设置和面板设置复用 Mina UI 0.3.0，接入方式见[组件包说明](packages/charts/README.md#实验看板)。
