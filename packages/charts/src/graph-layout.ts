export type Point = { x: number; y: number };
export type Box = Point & { width: number; height: number };
export interface GraphNode<T = unknown> {
  id: string;
  label: string;
  description?: string;
  icon?: string;
  kind?: "start" | "end" | "task" | "decision" | "io";
  status?: string;
  progress?: number;
  duration?: number;
  group?: string;
  data?: T;
  position?: Point;
  width?: number;
  height?: number;
}
export interface GraphEdge {
  source: string;
  target: string;
  label?: string;
  sourcePort?: string;
  targetPort?: string;
}
export type Direction = "LR" | "TB";
export type Route = { points: Point[]; label?: Point };
export interface Layout {
  boxes: Map<string, Box>;
  groups: Map<string, Box>;
  routes: Map<string, Route>;
}
export function analyzeGraph<T>(
  nodes: readonly GraphNode<T>[],
  edges: readonly GraphEdge[],
) {
  const byId = new Map<string, GraphNode<T>>(),
    parents = new Map<string, string[]>(),
    children = new Map<string, string[]>(),
    errors: string[] = [];
  for (const n of nodes) {
    if (!n.id || byId.has(n.id)) {
      errors.push("重复或空节点 " + n.id);
      continue;
    }
    byId.set(n.id, n);
    parents.set(n.id, []);
    children.set(n.id, []);
  }
  const valid = edges.filter((e) => {
    if (!byId.has(e.source) || !byId.has(e.target)) {
      errors.push("缺少节点 " + e.source + " → " + e.target);
      return false;
    }
    parents.get(e.target)!.push(e.source);
    children.get(e.source)!.push(e.target);
    return true;
  });
  const counts = new Map([...parents].map(([k, v]) => [k, v.length]));
  const order = [...byId.keys()].filter((id) => counts.get(id) === 0);
  for (const id of order)
    for (const next of children.get(id)!) {
      const count = counts.get(next)! - 1;
      counts.set(next, count);
      if (!count) order.push(next);
    }
  return {
    byId,
    parents,
    children,
    edges: valid,
    errors,
    order,
    cyclic: order.length < byId.size,
  };
}
