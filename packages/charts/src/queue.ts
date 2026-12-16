import type { Point } from "./charts/data.js";
export interface SeriesRequest {
  source: string;
  metric: string;
  revision: number;
}
export interface SeriesPage {
  items: Point[];
  nextCursor: number | null;
}
export type SeriesLoader = (
  source: SeriesRequest,
  cursor: number,
  signal: AbortSignal,
) => Promise<SeriesPage>;
type Job = {
  request: SeriesRequest;
  priority: boolean;
  controller: AbortController;
  listeners: Set<(points?: Point[], error?: unknown) => void>;
};

/** One instance per dataset. A revision identifies an append-only sequence. */
export class SeriesQueue {
  private jobs = new Map<string, Job>();
  private cache = new Map<string, Point[]>();
  private pending: Job[] = [];
  private active = 0;
  private count = 0;
  constructor(
    private load: SeriesLoader,
    private limit = 300000,
  ) {}
  read(request: SeriesRequest, signal: AbortSignal, priority = true): Promise<Point[]> {
    const key = this.key(request);
    if (signal.aborted) return Promise.reject(signal.reason);
    let entry = this.jobs.get(key);
    if (!entry) {
      entry = { request, priority, controller: new AbortController(), listeners: new Set() };
      this.jobs.set(key, entry);
      this.pending.push(entry);
    }
    const job = entry;
    job.priority ||= priority;
    return new Promise((resolve, reject) => {
      function finish(points?: Point[], error?: unknown) {
        signal.removeEventListener("abort", cancel);
        job.listeners.delete(finish);
        if (points) resolve(points);
        else reject(error);
      }
      const cancel = () => {
        finish(undefined, signal.reason);
        if (!job.listeners.size) {
          if (this.jobs.get(key) === job) this.jobs.delete(key);
          job.controller.abort();
        }
      };
      job.listeners.add(finish);
      signal.addEventListener("abort", cancel, { once: true });
      queueMicrotask(() => this.pump());
    });
  }
  private key(r: SeriesRequest) {
    return JSON.stringify([r.source, r.metric, r.revision]);
  }
  private pump() {
    while (this.pending.length && this.active < 3) {
      const i = this.pending.findIndex((job) => job.priority);
      const [job] = this.pending.splice(Math.max(0, i), 1);
      if (!job.listeners.size) continue;
      this.active++;
      void this.run(job);
    }
  }
  private async run(job: Job) {
    const key = this.key(job.request);
    try {
      const previous = this.cache.get(key) ?? [];
      const points = previous.slice();
      let cursor: number | null = points.at(-1)?.offset ?? -1;
      while (cursor !== null) {
        const page: SeriesPage = await this.load(job.request, cursor, job.controller.signal);
        job.controller.signal.throwIfAborted();
        if (page.nextCursor !== null && !(page.nextCursor > cursor)) throw new Error("分页游标没有前进");
        for (const point of page.items) points.push(point);
        cursor = page.nextCursor;
      }
      this.count -= this.cache.get(key)?.length ?? 0;
      this.cache.delete(key);
      this.cache.set(key, points);
      this.count += points.length;
      while (this.cache.size && (this.count > this.limit || this.cache.size > 1000)) {
        const [first, old] = this.cache.entries().next().value!;
        this.count -= old.length;
        this.cache.delete(first);
      }
      job.listeners.forEach((f) => f(points));
    } catch (error) {
      job.listeners.forEach((f) => f(undefined, error));
    } finally {
      if (this.jobs.get(key) === job) this.jobs.delete(key);
      this.active--;
      this.pump();
    }
  }
}
