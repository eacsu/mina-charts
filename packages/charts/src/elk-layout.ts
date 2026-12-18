import type { ElkNode, ElkExtendedEdge, ELK } from "elkjs/lib/elk-api.js";
import type {
  GraphNode,
  GraphEdge,
  Direction,
  Layout,
  Box,
  Route,
} from "./graph-layout.js";
export function elkInput(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
  direction: Direction,
): ElkNode {
  const children: ElkNode[] = [],
    groups = new Map<string, ElkNode>();
  const map = new Map<string, ElkNode>();
  for (const [i, n] of nodes.entries()) {
    const leaf: ElkNode = {
      id: "n" + i,
      width: n.width,
      height: n.height,
      ports: [],
    };
    map.set(n.id, leaf);
    if (!n.group) {
      children.push(leaf);
      continue;
    }
    if (!groups.has(n.group)) {
      const group = {
        id: "g" + groups.size,
        children: [],
        layoutOptions: { "elk.padding": "[top=34,left=16,bottom=16,right=16]" },
      };
      groups.set(n.group, group);
      children.push(group);
    }
    groups.get(n.group)!.children!.push(leaf);
  }
  function port(id: string, key?: string) {
    const n = map.get(id)!;
    if (!key) return n.id;
    const pid = n.id + ":" + key;
    if (!n.ports!.some((p) => p.id === pid))
      n.ports!.push({ id: pid, width: 1, height: 1 });
    return pid;
  }
  const wires: ElkExtendedEdge[] = edges.map((e, i) => ({
    id: "e" + i,
    sources: [port(e.source, e.sourcePort)],
    targets: [port(e.target, e.targetPort)],
    labels: e.label
      ? [
          {
            text: e.label,
            width: Math.min(200, Array.from(e.label).length * 12 + 12),
            height: 18,
          },
        ]
      : [],
  }));
  return {
    id: "root",
    children,
    edges: wires,
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction === "LR" ? "RIGHT" : "DOWN",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.spacing.nodeNode": "24",
      "elk.layered.spacing.nodeNodeBetweenLayers": "54",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.json.edgeCoords": "ROOT",
      "elk.json.shapeCoords": "ROOT",
    },
  };
}

export function unpackLayout(
  result: ElkNode,
  nodes: readonly GraphNode[],
): Layout {
  const boxes = new Map<string, Box>(),
    groups = new Map<string, Box>(),
    routes = new Map<string, Route>();
  const keys = [...new Set(nodes.flatMap((n) => (n.group ? [n.group] : [])))];
  function read(n: ElkNode) {
    const box = {
      x: n.x ?? 0,
      y: n.y ?? 0,
      width: n.width ?? 1,
      height: n.height ?? 1,
    };
    if (n.id.startsWith("g")) groups.set(keys[+n.id.slice(1)], box);
    if (n.id.startsWith("n")) boxes.set(nodes[+n.id.slice(1)].id, box);
    for (const e of n.edges ?? []) {
      const s = e.sections?.[0],
        l = e.labels?.[0];
      if (s)
        routes.set(e.id, {
          points: [s.startPoint, ...(s.bendPoints ?? []), s.endPoint],
          label: l && {
            x: (l.x ?? 0) + (l.width ?? 0) / 2,
            y: (l.y ?? 0) + 12,
          },
        });
    }
    n.children?.forEach(read);
  }
  read(result);
  return { boxes, groups, routes };
}

export async function runElk(input: ElkNode) {
  const { default: Constructor } = await import("elkjs/lib/elk.bundled.js");
  const elk = new (Constructor as unknown as new () => ELK)();
  return elk.layout(input) as Promise<ElkNode>;
}
