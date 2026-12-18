import { useState, useMemo } from "react";
import { Button, ViewSwitcher } from "@eacsu/mina-ui";
import { DagGraph, Flowchart, TreeGraph, ModelGraph, type GraphNode } from "@eacsu/mina-charts/graph";
function Direction({ onChange, value }: { value: "LR" | "TB"; onChange: (d: "LR" | "TB") => void }) {
  return (
    <ViewSwitcher
      label="布局方向"
      value={value}
      items={[
        { value: "LR", label: "从左到右" },
        { value: "TB", label: "从上到下" },
      ]}
      onValueChange={(v) => onChange(v as "LR" | "TB")}
    />
  );
}
const flow: GraphNode[] = [
  { id: "start", label: "开始", kind: "start" },
  { id: "in", label: "导入音频", kind: "io" },
  { id: "verify", label: "质检通过？", kind: "decision" },
  { id: "fix", label: "人工复核" },
  { id: "out", label: "入库", kind: "end" },
];
function links(pairs: string[][]) {
  return pairs.map(([source, target, label]) => ({ source, target, label }));
}
const wires = links([
  ["start", "in"],
  ["in", "verify"],
  ["verify", "out", "通过"],
  ["verify", "fix", "待复核"],
  ["fix", "in", "重新提交"],
]);
export function Flow() {
  const [d, set] = useState<"LR" | "TB">(() => (matchMedia("(max-width: 650px)").matches ? "TB" : "LR"));
  return (
    <>
      <Direction value={d} onChange={set} />
      <Flowchart nodes={flow} edges={wires} direction={d} />
    </>
  );
}
const tasks: GraphNode[] = [
  "下载语料",
  "清洗音频",
  "划分样本",
  "基线训练",
  "增广训练",
  "对照评估",
  "导出 ONNX",
  "灰度部署",
].map((label, i) => ({
  label,
  id: "t" + i,
  group: i === 3 || i === 4 ? "并行训练" : undefined,
  status: ["成功", "成功", "成功", "运行中", "失败", "等待", "等待", "等待"][i],
  duration: [3200, 1420, 970, 84320, 13410][i],
  progress: [1, 1, 1, 0.64, 0.12][i],
}));
const edges = links([
  ["t0", "t1"],
  ["t1", "t2"],
  ["t2", "t3"],
  ["t2", "t4"],
  ["t3", "t5"],
  ["t4", "t5"],
  ["t5", "t6"],
  ["t6", "t7"],
]);
const loop = [...edges, { source: "t6", target: "t3" }];
export function Pipeline() {
  const [d, set] = useState<"LR" | "TB">(() => (matchMedia("(max-width: 650px)").matches ? "TB" : "LR"));
  const [retry, restart] = useState(false);
  const [cycle, toggle] = useState(false);
  return (
    <>
      <div className="mc-tools">
        <Direction value={d} onChange={set} />
        <Button onClick={() => restart(!retry)}>{retry ? "还原失败" : "重试增广训练"}</Button>
        <Button variant="ghost" selected={cycle} onClick={() => toggle(!cycle)}>
          模拟循环依赖
        </Button>
      </div>
      <DagGraph
        nodes={
          retry ? tasks.map((n) => (n.id === "t4" ? { ...n, progress: 0.36, status: "运行中" } : n)) : tasks
        }
        edges={cycle ? loop : edges}
        direction={d}
        height={d === "LR" ? 385 : 608}
      />
    </>
  );
}
const tree = [
  { id: "root", label: "语料仓库" },
  { id: "train", parentId: "root", label: "训练集" },
  { id: "eval", parentId: "root", label: "验证集", hasChildren: true },
  { id: "music", parentId: "train", label: "音乐" },
  { id: "speech", parentId: "train", label: "语音" },
  { id: "dialect", parentId: "speech", label: "地方方言" },
];
export function Tree() {
  const [large, toggle] = useState(false);
  const many = useMemo(
    () =>
      large
        ? Array.from({ length: 10000 }, (_, i) => ({
            id: "node-" + i,
            label: "分类 " + i,
            parentId: i ? "node-" + Math.floor((i - 1) / 4) : undefined,
          }))
        : [],
    [large],
  );
  const [d, set] = useState<"LR" | "TB">(() => (matchMedia("(max-width: 650px)").matches ? "TB" : "LR"));
  return (
    <>
      <Direction value={d} onChange={set} />
      <Button variant="ghost" selected={large} onClick={() => toggle(!large)}>
        10,000 个分类
      </Button>
      <TreeGraph
        key={String(large)}
        nodes={large ? many : tree}
        direction={d}
        loadChildren={async () => [
          { id: "public", label: "公开评测" },
          { id: "private", label: "内部评测" },
        ]}
      />
    </>
  );
}
const layers = Array.from({ length: 1024 }, (_, i) => ({
  id: String(i),
  name: "encoder." + i,
  class_name: i % 2 ? "Linear" : "LayerNorm",
  output_shape: [1, 128, 512],
  num_parameters: i % 2 ? 262656 : 1024,
}));
const chain = layers.slice(1).map((n, i) => [String(i), n.id]);
export function Large() {
  return <ModelGraph nodes={layers} edges={chain} />;
}
