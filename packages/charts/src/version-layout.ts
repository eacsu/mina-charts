export interface VersionNode<T = unknown> {
  id: string;
  parentIds?: readonly string[];
  title: string;
  description?: string;
  author?: string;
  timestamp?: number;
  branches?: readonly string[];
  tags?: readonly string[];
  special?: string;
  data?: T;
}
export type Rail = {
  from: number;
  to: number;
  source: string;
  target: string;
  start: boolean;
  end: boolean;
  pending: boolean;
};
export function versionLayout<T>(versions: readonly VersionNode<T>[]) {
  const seen = new Set<string>(),
    errors: string[] = [];
  const data = versions.filter((v) => {
    if (!v.id || seen.has(v.id)) {
      errors.push("重复或空版本标识 " + v.id);
      return false;
    }
    seen.add(v.id);
    return true;
  });
  // The open lanes depend only on the prefix, so appending history never shifts existing points.
  // Store maximal vertical spans once, including unresolved off-page parents.
  // Construct per-row paths only when a visible row is actually rendered.
  const lanes: { first: number; last: number; target: string }[][] = [];
  const pending = new Map<string, number>(),
    free: number[] = [],
    done = new Set<string>();
  const links = new Map<string, string[]>(),
    children = new Map<string, string[]>();
  function slot() {
    if (free.length) return free.pop()!;
    lanes.push([]);
    return lanes.length - 1;
  }
  const rows = data.map((node, index) => {
    const starts: Rail[] = [];
    const existing = pending.get(node.id);
    const lane = existing ?? slot();
    if (existing !== undefined) {
      pending.delete(node.id);
      lanes[lane].at(-1)!.last = index;
    }
    done.add(node.id);
    const parents = Array.from(new Set(node.parentIds)).filter((id) => {
      if (!id || done.has(id)) {
        errors.push(node.id + " 的父版本无效或顺序错误 " + id);
        return false;
      }
      const list = children.get(id) ?? [];
      list.push(node.id);
      children.set(id, list);
      return true;
    });
    links.set(node.id, parents);
    free.push(lane);
    parents.forEach((id) => {
      let to = pending.get(id);
      if (to === undefined) {
        to = slot();
        pending.set(id, to);
        lanes[to].push({ first: index + 1, last: Infinity, target: id });
      }
      starts.push({
        from: lane,
        to,
        source: node.id,
        target: id,
        start: true,
        end: false,
        pending: !seen.has(id),
      });
    });
    return {
      node,
      lane,
      get rails() {
        const paths: Rail[] = [];
        lanes.forEach((spans, i) => {
          let lo = 0,
            hi = spans.length;
          while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (spans[mid].last < index) lo = mid + 1;
            else hi = mid;
          }
          const span = spans[lo];
          if (span && span.first <= index)
            paths.push({
              from: i,
              to: i,
              source: span.target,
              target: span.target,
              start: false,
              end: span.last === index,
              pending: !seen.has(span.target),
            });
        });
        return paths.concat(starts);
      },
    };
  });
  const width = Math.max(1, lanes.length);
  return { rows, width, errors, links, children };
}

export { reachable } from "./reach.js";
