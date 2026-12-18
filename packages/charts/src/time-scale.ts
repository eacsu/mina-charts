import { timeTicks, utcTicks } from "d3-time";
export interface TimeViewport {
  start: number;
  end: number;
}
export type TimeMode = "relative" | "local" | "utc";
export interface TimelineItem<T = unknown> {
  id: string;
  trackId: string;
  start: number;
  end?: number;
  label?: string;
  status?: string;
  color?: string;
  data?: T;
}
export interface GanttTask<T = unknown> extends Omit<
  TimelineItem<T>,
  "trackId"
> {
  trackId?: string;
  parentId?: string;
  dependsOn?: readonly string[];
  owner?: string;
  progress?: number;
  milestone?: boolean;
  planned?: TimeViewport;
  phases?: readonly (TimeViewport & { label: string; color?: string })[];
  critical?: boolean;
}
export interface TimeTrack {
  id: string;
  label: string;
  parentId?: string;
  description?: string;
}
export function validRange(v: TimeViewport) {
  return Number.isFinite(v.start) && Number.isFinite(v.end) && v.end > v.start;
}
export function timeScale(v: TimeViewport, width: number) {
  if (!validRange(v) || !Number.isFinite(width) || width <= 0)
    throw RangeError("无效时间窗口");
  const scale = width / (v.end - v.start);
  return {
    x: (t: number) => (t - v.start) * scale,
    time: (x: number) => v.start + x / scale,
  };
}
const day = 86400000;
export function durationText(ms: number) {
  const unit =
    Math.abs(ms) >= day
      ? day
      : Math.abs(ms) >= 3600000
        ? 3600000
        : Math.abs(ms) >= 60000
          ? 60000
          : Math.abs(ms) >= 1000
            ? 1000
            : 1;
  return (
    +(ms / unit).toFixed(3) +
    ({ 1: " ms", 1000: " s", 60000: " min", 3600000: " h", 86400000: " 天" }[
      unit
    ] ?? "")
  );
}
export function timeTicksFor(v: TimeViewport, width: number, mode: TimeMode) {
  const count = Math.max(2, Math.floor(width / 93)),
    span = v.end - v.start;
  if (mode === "relative") {
    const step = span / count;
    const base = 10 ** Math.floor(Math.log10(step));
    const interval = ([1, 2, 5, 10].find((f) => f * base >= step) ?? 10) * base;
    const first = Math.ceil(v.start / interval) * interval;
    return Array.from({ length: count + 1 }, (_, i) => first + i * interval)
      .filter((t) => t <= v.end)
      .map((t) => ({ t, top: "相对时间", text: durationText(t) }));
  }
  const ticks = (mode === "utc" ? utcTicks : timeTicks)(
    new Date(v.start),
    new Date(v.end),
    count,
  );
  const fmt = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("zh-CN", {
      ...options,
      timeZone: mode === "utc" ? "UTC" : undefined,
      hourCycle: "h23",
    });
  const major = fmt(
    span > day * 3
      ? { year: "numeric" }
      : { year: "numeric", month: "short", day: "numeric" },
  );
  const minor = fmt(
    span > day * 730
      ? { year: "numeric" }
      : span > day * 3
        ? { month: "numeric", day: "numeric" }
        : {
            hour: "2-digit",
            minute: "2-digit",
            second: span < 3600000 ? "2-digit" : undefined,
            fractionalSecondDigits: span < 10000 ? 3 : undefined,
          },
  );
  return ticks.map((d) => ({
    t: +d,
    top: major.format(d),
    text: minor.format(d),
  }));
}

// Earliest finishing lane first. Equal endpoints can share a lane.
export function arrangeIntervals<T extends { start: number; end?: number }>(
  items: readonly T[],
) {
  const heap: { until: number; lane: number }[] = [];
  const entries = [...items]
    .sort((a, b) => a.start - b.start)
    .map((item) => {
      const free = heap.length && heap[0].until <= item.start;
      const lane = free ? heap[0].lane : heap.length;
      const next = { lane, until: item.end ?? item.start };
      if (free) {
        let i = 0;
        while (i * 2 + 1 < heap.length) {
          let j = i * 2 + 1;
          if (heap[j + 1] && heap[j + 1].until < heap[j].until) j++;
          if (heap[j].until >= next.until) break;
          heap[i] = heap[j];
          i = j;
        }
        heap[i] = next;
      } else {
        let i = heap.length;
        while (i > 0 && heap[(i - 1) >> 1].until > next.until) {
          heap[i] = heap[(i - 1) >> 1];
          i = (i - 1) >> 1;
        }
        heap[i] = next;
      }
      return { item, lane };
    });
  return { entries, count: heap.length };
}

export function criticalPath(tasks: readonly GanttTask[]) {
  const nodes = new Map(tasks.map((t) => [t.id, t]));
  const after = new Map<string, string[]>(),
    remaining = new Map<string, number>(),
    finish = new Map<string, number>(),
    previous = new Map<string, string>();
  const summaries = new Set(tasks.map((t) => t.parentId));
  const order: string[] = [];
  if (nodes.size !== tasks.length) return { ids: [], error: "任务标识重复" };
  for (const t of tasks) {
    if (
      !t.id ||
      !Number.isFinite(t.start) ||
      !Number.isFinite(t.end ?? t.start) ||
      (t.end ?? t.start) < t.start
    )
      return { ids: [], error: "无效任务区间" };
    const parents = t.dependsOn ?? [];
    remaining.set(t.id, parents.length);
    if (!parents.length) order.push(t.id);
    for (const id of parents) {
      if (!nodes.has(id)) return { ids: [], error: "缺少前置任务 " + id };
      const group = after.get(id) ?? [];
      group.push(t.id);
      after.set(id, group);
    }
  }
  let last = "";
  for (const id of order) {
    const t = nodes.get(id)!;
    let start = 0;
    for (const p of t.dependsOn ?? [])
      if (finish.get(p)! >= start) {
        start = finish.get(p)!;
        previous.set(id, p);
      }
    // Summary bars reflect the span of their children and do not add work.
    const duration =
      summaries.has(id) || t.milestone ? 0 : (t.end ?? t.start) - t.start;
    finish.set(id, start + duration);
    if (!last || finish.get(id)! >= finish.get(last)!) last = id;
    for (const child of after.get(id) ?? []) {
      const rest = remaining.get(child)! - 1;
      remaining.set(child, rest);
      if (!rest) order.push(child);
    }
  }
  if (order.length !== tasks.length)
    return { ids: [], error: "循环依赖，无法计算关键路径" };
  const ids: string[] = [];
  while (last) {
    ids.push(last);
    last = previous.get(last) ?? "";
  }
  return { ids: ids.reverse(), error: "" };
}
