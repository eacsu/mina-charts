import { useState, useMemo } from "react";
import { Button, ViewSwitcher } from "@eacsu/mina-ui";
import {
  VersionGraph,
  VersionHistory,
  VersionExplorer,
  VersionDetails,
  FileChanges,
  type VersionNode,
  type FileChange,
} from "@eacsu/mina-charts/versions";

const history = [
  ["5f8f918c", "发布训练集与验证集", "cc318f44"],
  ["cc318f44", "合并人工复核和自动清洗", "fa313667", "29113d57"],
  ["29113d57", "修正 37 条专业术语转写", "e3263992"],
  ["fa313667", "剔除重复样本与静音片段", "caf72642"],
  ["e3263992", "复核低置信度标注", "9bdce184"],
  ["caf72642", "统一采样率到 24 kHz", "9bdce184"],
  ["9bdce184", "建立音频质量基线", "950a2f39"],
  ["950a2f39", "导入电力电子语音语料"],
];
const versions: VersionNode[] = history.map(([id, title, ...parentIds], i) => ({
  id,
  title,
  parentIds,
  author: ["林越", "张琪", "沈微"][i % 3],
  timestamp: Date.UTC(2026, 11, 18 - i, 7, 14),
  branches: (
    { 0: ["main"], 2: ["review"], 3: ["clean"] } as Record<number, string[]>
  )[i],
  tags: i === 0 ? ["v2.0"] : i === 6 ? ["v1.0"] : [],
  description: [
    "按说话人隔离训练与验证样本，发布 10 小时复核语料。",
    "保留清洗后的音频，并同步审核分支中的人工转写。",
    "统一整流桥、晶闸管等术语。",
    "删除静音样本，保留去重清单。",
    "抽检弱标签并记录审核状态。",
    "统一训练输入格式。",
    "记录信噪比与时长。",
    "保存原始索引和分片。",
  ][i],
}));
const snapshots: Record<string, Record<string, string>> = {};
for (const v of versions.slice().reverse()) {
  const index = versions.indexOf(v);
  const files = { ...snapshots[v.parentIds?.[0] ?? ""] };
  if (index === 7)
    Object.assign(files, {
      "data/raw.flac": "原始语料 · 11 小时",
      "data/noise.flac": "待清洗样本",
      "README.md": "电力电子语音语料",
    });
  if (index === 6) files["quality.csv"] = "snr,duration\n28.4,39600";
  if (index === 5) {
    files["data/train.flac"] = "24 kHz · PCM";
    delete files["data/raw.flac"];
  }
  if (index === 4) files["review.json"] = '{"reviewed": 180}';
  if (index === 3) {
    delete files["data/noise.flac"];
    files["quality.csv"] = "snr,duration\n31.2,36000";
  }
  if (index === 2 || index === 1)
    files["review.json"] = '{"reviewed": 180, "corrected": 37}';
  if (index === 0)
    Object.assign(files, {
      "README.md": "电力电子语音语料 v2 · 10 h",
      "data/val.flac": "验证集 · 1 小时",
      "data/train.flac": "训练集 · 9 小时",
    });
  snapshots[v.id] = files;
}
function diff(id: string, base?: string) {
  const current = snapshots[id],
    before =
      snapshots[
        base ?? versions.find((v) => v.id === id)?.parentIds?.[0] ?? ""
      ] ?? {};
  const files: FileChange[] = [];
  const rename = !!before["data/raw.flac"] && !!current["data/train.flac"];
  for (const path of new Set([
    ...Object.keys(before),
    ...Object.keys(current),
  ])) {
    if (before[path] === current[path] || (rename && path === "data/raw.flac"))
      continue;
    const previousPath =
      rename && path === "data/train.flac" ? "data/raw.flac" : undefined;
    files.push({
      path,
      previousPath,
      kind: previousPath
        ? "renamed"
        : !current[path]
          ? "deleted"
          : before[path]
            ? "modified"
            : "added",
      size: path.endsWith("flac")
        ? 92160000
        : new Blob([current[path] ?? before[path]]).size,
    });
  }
  return files;
}
export function Explorer() {
  return (
    <VersionExplorer
      versions={versions}
      currentId={versions[0].id}
      loadDetails={async (id, signal) => {
        signal.throwIfAborted();
        return versions.find((v) => v.id === id)!;
      }}
      loadChanges={async (id, base) => diff(id, base)}
      loadSnapshot={async (id, { path, query }) => {
        const prefix = path ? path + "/" : "";
        const items = new Set(
          Object.keys(snapshots[id])
            .filter((k) => k.startsWith(prefix))
            .map((k) => prefix + k.slice(prefix.length).split("/")[0])
            .filter((k) => k.includes(query)),
        );
        return {
          entries: [...items].sort().map((path) =>
            snapshots[id][path]
              ? {
                  type: "file",
                  path,
                  size: path.endsWith("flac")
                    ? 92160000
                    : new Blob([snapshots[id][path]]).size,
                }
              : { type: "directory", path },
          ),
        };
      }}
      renderPreview={(file, id, base) => (
        <>
          {[base, id].map(
            (k) =>
              k && (
                <div key={k}>
                  <strong>{k}</strong>
                  <p style={{ whiteSpace: "pre-wrap" }}>
                    {snapshots[k][file.path] ?? "当前版本不含此文件"}
                  </p>
                </div>
              ),
          )}
        </>
      )}
    />
  );
}
export function History() {
  return <VersionHistory versions={versions} currentId={versions[0].id} />;
}
export function Details() {
  const [v, set] = useState(0);
  return (
    <>
      <Button onClick={() => set((v + 1) % versions.length)}>下一版本</Button>
      <VersionDetails version={versions[v]} />
    </>
  );
}
export function Changes() {
  const [path, set] = useState("");
  return (
    <>
      <FileChanges
        files={diff(versions[0].id, versions[6].id)}
        onSelect={(v) => set(v.path)}
        selectedPath={path}
      />
      <p>{path}</p>
    </>
  );
}
export function Rails() {
  const [mode, set] = useState("分支"),
    [n, more] = useState(5);
  const longHistory = useMemo(
    () =>
      mode === "5,000 个版本"
        ? Array.from({ length: 5000 }, (_, i) => ({
            id: "rev-" + i,
            title: "样本复核批次 " + i,
            author: "review-bot",
            parentIds:
              i === 4999
                ? []
                : i % 10 === 0
                  ? ["rev-" + (i + 1), "rev-" + (i + 2)]
                  : ["rev-" + Math.min(4999, i + 2)],
          }))
        : [],
    [mode],
  );
  return (
    <>
      <ViewSwitcher
        label="历史类型"
        items={["分支", "关系未知", "5,000 个版本", "空数据", "加载失败"].map(
          (value) => ({
            value,
            label: value,
          }),
        )}
        value={mode}
        onValueChange={set}
      />
      <VersionGraph
        versions={
          mode === "分支"
            ? versions.slice(0, n)
            : mode === "关系未知"
              ? versions.map((v) => ({ ...v, parentIds: undefined }))
              : longHistory
        }
        currentId={longHistory.length ? "rev-3200" : versions[0].id}
        onLoadMore={
          mode === "分支" && n < versions.length
            ? () => more(versions.length)
            : undefined
        }
        error={mode === "加载失败" ? "读取历史失败" : undefined}
        onRetry={() => set("分支")}
      />
    </>
  );
}
