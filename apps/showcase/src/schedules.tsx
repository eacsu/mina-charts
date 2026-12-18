import { useState } from "react";
import { Button } from "@eacsu/mina-ui";
import { Timeline, Gantt, type GanttTask, type TimeViewport } from "@eacsu/mina-charts/time";
import { DagGraph } from "@eacsu/mina-charts/graph";

const tracks = [
  { id: "main", label: "协调 Agent" },
  { id: "tools", label: "并行工具" },
  { id: "review", label: "审核 Agent" },
];
const calls = [
  { id: "start", trackId: "main", label: "拆分问题", start: 0, end: 560 },
  {
    id: "docs",
    trackId: "tools",
    label: "检索技术文档",
    start: 600,
    end: 2110,
  },
  {
    id: "code",
    trackId: "tools",
    label: "查找调用位置",
    start: 610,
    end: 1670,
  },
  {
    id: "bench",
    trackId: "tools",
    label: "执行基准测试",
    start: 1700,
    end: 3400,
  },
  {
    id: "review",
    trackId: "review",
    label: "核查引用与结论",
    start: 3460,
    end: 4780,
  },
  { id: "done", trackId: "main", label: "提交答复", start: 4840, end: 5550 },
];
const nodes = calls.map((t) => ({
  ...t,
  duration: t.end - t.start,
  status: "已完成",
}));
const edges = [
  ["start", "docs"],
  ["start", "code"],
  ["code", "bench"],
  ["docs", "review"],
  ["bench", "review"],
  ["review", "done"],
].map(([source, target]) => ({ source, target }));
export function Agents() {
  const [id, pick] = useState("docs");
  const narrow = matchMedia("(max-width:650px)").matches;
  return (
    <>
      <DagGraph
        nodes={nodes}
        edges={edges}
        selectedIds={[id]}
        onSelectionChange={(ids) => pick(ids.at(-1) ?? "")}
        direction={narrow ? "TB" : "LR"}
        height={narrow ? 480 : 232}
        draggable={false}
      />
      <Timeline items={calls} tracks={tracks} selectedId={id} onSelect={pick} height={222} />
    </>
  );
}
const events = [...calls, { id: "commit", label: "输出已确认", trackId: "main", start: 5600 }];
export function TimelineDemo() {
  const [v, set] = useState<TimeViewport>();
  const [sync, toggle] = useState(false);
  return (
    <>
      <Button selected={sync} onClick={() => toggle(!sync)}>
        同步第二条时间轴
      </Button>
      <Timeline
        tracks={tracks}
        items={events}
        viewport={v}
        onViewportChange={set}
        markers={[{ time: 3500, label: "复核" }]}
        height={250}
      />
      {sync && (
        <Timeline
          viewport={v}
          onViewportChange={set}
          items={calls.filter((c) => c.trackId === "tools")}
          height={145}
        />
      )}
    </>
  );
}

const day = 86400000,
  start = Date.UTC(2026, 10, 2);
const stamp = (d: number) => start + day * d;
function task(
  id: string,
  label: string,
  owner: string,
  a: number,
  b: number,
  parentId?: string,
  dependsOn?: string[],
): GanttTask {
  const progress = Math.min(1, Math.max(0, (23 - a) / Math.max(1, b - a)));
  return {
    id,
    label,
    owner,
    parentId,
    dependsOn,
    start: stamp(a),
    end: stamp(b),
    progress,
    status: progress === 1 ? "完成" : progress > 0 ? "推进中" : "未开始",
    milestone: a === b,
    planned: a !== b ? { start: stamp(Math.max(0, a - 2)), end: stamp(b - 1) } : undefined,
  };
}
const project = [
  task("platform", "语音平台交付", "林越", 0, 43),
  task("design", "接口与原型", "沈微", 0, 8, "platform"),
  task("api", "版本管理 API", "陈帆", 9, 25, "platform", ["design"]),
  task("ui", "审核工作台", "林越", 9, 28, "platform", ["design"]),
  task("migrate", "迁移数据", "张琪", 26, 31, "platform", ["api"]),
  task("test", "联调与验收", "陈帆", 32, 41, "platform", ["migrate", "ui"]),
  task("launch", "正式发布", "林越", 43, 43, "platform", ["test"]),
];
export function Project() {
  return (
    <>
      <Gantt
        mode="utc"
        tasks={project}
        now={stamp(23)}
        showCriticalPath
        height={356}
        renderDetails={(t) => (
          <p>
            {t.label} · {t.owner} · {t.status}
          </p>
        )}
      />
      <small>灰线表示计划工期，彩条表示实际工期。红色下划线标记关键路径，菱形标记里程碑。</small>
    </>
  );
}

const resources = Array.from({ length: 3 }, (_, s) => {
  const id = "node-0" + (s + 1);
  return [
    { id, label: id },
    ...Array.from({ length: 4 }, (_, g) => ({
      id: id + "-" + g,
      label: "GPU " + g,
      description: s === 2 ? "H100" : "A100",
      parentId: id,
    })),
  ];
}).flat();
const hour = 3600000;
const jobs: GanttTask[] = resources
  .filter((r) => r.id.length > 7)
  .flatMap(({ id: trackId }, i) => {
    const offset = start + hour * (i % 4) * 0.45;
    function job(j: number, label: string, status: string, a: number, b: number): GanttTask {
      return {
        id: trackId + "-" + j,
        trackId,
        label,
        status,
        start: offset + a * hour,
        end: offset + b * hour,
        phases:
          j === 2
            ? [
                {
                  start: offset + a * hour,
                  end: offset + (a + 0.4) * hour,
                  label: "载入",
                },
                {
                  start: offset + (a + 0.4) * hour,
                  end: offset + b * hour,
                  label: "计算",
                },
              ]
            : undefined,
      };
    }
    return [
      job(0, "ResNet-" + i, "完成", 0, 2.1),
      job(1, "ASR-" + i, i % 3 === 0 ? "失败" : "完成", 2.3, 4.8),
      job(2, "ASR-" + i, i % 3 === 0 ? "重试" : "运行中", 5, 8.8),
      job(3, "LoRA-" + i, "等待", 8.4, 11),
    ];
  });
export function Resources() {
  const [many, set] = useState(false);
  return (
    <>
      <Button selected={many} onClick={() => set(!many)}>
        {many ? "返回 GPU 集群" : "测试 10,000 个任务"}
      </Button>
      <Gantt
        variant="resource"
        mode="utc"
        now={start + 7 * hour}
        tasks={many ? stress : jobs}
        resources={many ? undefined : resources}
        height={445}
        showDependencies={false}
        renderDetails={(t) => (
          <strong>
            {t.trackId}　{t.label} / {t.status}
          </strong>
        )}
      />
    </>
  );
}
const stress = Array.from({ length: 10000 }, (_, i) => ({
  ...jobs[i % jobs.length],
  id: "run-" + i,
  trackId: "GPU " + Math.floor(i / 5),
}));
