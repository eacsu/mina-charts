import { useState } from "react";
import { MermaidRenderer } from "@eacsu/mina-charts/mermaid";
import { Button, Select, useMinaTheme } from "@eacsu/mina-ui";
const examples = [
  [
    "流程图",
    `flowchart TD
  A[导入音频] --> B{通过质检?}
  B -->|是| C[生成训练清单]
  B -->|否| D[人工复核]
  D --> B
  C --> E([发布数据集])`,
  ],
  [
    "时序图",
    `sequenceDiagram
  participant A as 调度器
  participant B as 训练节点
  A->>B: 提交训练任务
  B-->>A: 分配 GPU
  B-->>A: 返回检查点`,
  ],
  [
    "类图",
    `classDiagram
  Dataset "1" --> "*" Sample
  Dataset : +String name
  Sample : +String path
  Sample : +int duration`,
  ],
  [
    "状态图",
    `stateDiagram-v2
  [*] --> Queued
  Queued --> Running
  Running --> Failed
  Failed --> Queued
  Running --> Done
  Done --> [*]`,
  ],
  [
    "实体关系图",
    `erDiagram
  PROJECT ||--o{ RUN : includes
  RUN ||--o{ METRIC : logs
  RUN {
    string id PK
    string name
  }`,
  ],
  [
    "甘特图",
    `gantt
  title 模型交付
  dateFormat YYYY-MM-DD
  section 数据
  清洗 :a, 2026-11-01, 5d
  复核 :b, after a, 3d
  section 模型
  训练 :c, after b, 6d`,
  ],
  [
    "Git Graph",
    `gitGraph
  commit id: "initial"
  branch review
  checkout review
  commit id: "labels"
  checkout main
  commit id: "clean"
  merge review`,
  ],
  [
    "思维导图",
    `mindmap
  root((训练管线))
    数据
      采样
      标注
    模型
      训练
      验证`,
  ],
  [
    "时间轴",
    `timeline
  title 模型迭代
  2024 : 基线模型
  2025 : 多语言语料
  2026 : 流式推理`,
  ],
];
export function MermaidLab() {
  const [index, choose] = useState(0);
  const [source, edit] = useState(examples[0][1]);
  const { theme, setPreference } = useMinaTheme();
  return (
    <div className="mc-work">
      <div className="mc-tools">
        <Select
          label="图形类型"
          value={String(index)}
          options={examples.map(([label], i) => ({ value: String(i), label }))}
          onValueChange={(v) => {
            choose(+v);
            edit(examples[+v][1]);
          }}
        />
        <Button variant="ghost" onClick={() => edit(examples[index][1])}>
          还原示例
        </Button>
        <Button
          variant="ghost"
          onClick={() =>
            setPreference(theme === "abyssus" ? "vallum" : "abyssus")
          }
        >
          切换主题
        </Button>
      </div>
      <div className="mermaid-lab">
        <textarea
          spellCheck={false}
          aria-label="Mermaid 源码"
          value={source}
          onChange={(e) => edit(e.target.value)}
        />
        <MermaidRenderer source={source} height={392} />
      </div>
    </div>
  );
}
export function Simple() {
  const [i, set] = useState(0);
  return (
    <>
      <Button onClick={() => set((i + 1) % examples.length)}>下一张图</Button>
      <MermaidRenderer source={examples[i][1]} />
    </>
  );
}
