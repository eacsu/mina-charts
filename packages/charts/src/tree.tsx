import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@eacsu/mina-ui";
import { stratify, tree } from "d3-hierarchy";
import { Flowchart, type GraphProps } from "./diagram.js";
import {
  type GraphNode,
  type GraphEdge,
  type Direction,
  type Layout,
} from "./graph-layout.js";
import { useValue, Notice } from "./workbench.js";

export interface TreeNode<T = unknown> extends GraphNode<T> {
  parentId?: string;
  hasChildren?: boolean;
}
export interface TreeGraphProps<T = unknown> extends Omit<
  GraphProps<T>,
  "nodes" | "edges" | "layout" | "onSearch"
> {
  nodes: readonly TreeNode<T>[];
  collapsedIds?: string[];
  onCollapse?: (ids: string[]) => void;
  loadChildren?: (
    node: TreeNode<T>,
    signal: AbortSignal,
  ) => Promise<readonly TreeNode<T>[]>;
}
function treeLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
  direction: Direction,
): Layout {
  const parent = new Map(edges.map((e) => [e.target, e.source]));
  const root = stratify<GraphNode>()
    .id((n) => n.id)
    .parentId((n) => parent.get(n.id))(nodes);
  const lr = direction === "LR",
    w = Math.max(...nodes.map((n) => n.width!)),
    h = Math.max(...nodes.map((n) => n.height!));
  const placed = tree<GraphNode>()
    .nodeSize(lr ? [h + 24, w + 54] : [w + 24, h + 54])(root)
    .descendants();
  const min = Math.min(...placed.map((n) => n.x));
  const boxes = new Map(
    placed.map(({ x, y, data: n }) => [
      n.id,
      {
        x: 12 + (lr ? y : x - min),
        y: 12 + (lr ? x - min : y),
        width: n.width!,
        height: n.height!,
      },
    ]),
  );
  return { boxes, groups: new Map(), routes: new Map() };
}
export function TreeGraph<T>({
  nodes,
  loadChildren,
  collapsedIds,
  onCollapse,
  renderNode,
  ...props
}: TreeGraphProps<T>) {
  const [folded, fold] = useValue(collapsedIds, [], onCollapse);
  const [loaded, set] = useState(new Map<string, readonly TreeNode<T>[]>());
  const requests = useRef(new Map<string, AbortController>());
  const [loading, setLoading] = useState<string[]>([]),
    [error, fail] = useState("");
  useEffect(() => {
    const pending = requests.current;
    return () => {
      pending.forEach((c) => c.abort());
      pending.clear();
    };
  }, []);
  const data = useMemo(() => {
    const all = [...nodes, ...[...loaded.values()].flat()];
    const byId = new Map(all.map((n) => [n.id, n]));
    const children = new Map<string, TreeNode<T>[]>();
    for (const n of all) {
      const k = n.parentId ?? "";
      const list = children.get(k) ?? [];
      list.push(n);
      children.set(k, list);
    }
    const walk = [...(children.get("") ?? [])];
    const seen = new Set<string>();
    for (const n of walk) {
      if (seen.has(n.id)) break;
      seen.add(n.id);
      for (const ch of children.get(n.id) ?? []) walk.push(ch);
    }
    return {
      all,
      byId,
      children,
      invalid:
        all.length > 0 &&
        (children.get("")?.length !== 1 ||
          seen.size !== all.length ||
          byId.has("")),
    };
  }, [nodes, loaded]);
  const visible = useMemo(() => {
    const hidden = new Set(folded);
    const shown = [...(data.children.get("") ?? [])],
      edges: GraphEdge[] = [];
    if (!data.invalid)
      for (const n of shown) {
        if (n.parentId) edges.push({ source: n.parentId, target: n.id });
        if (!hidden.has(n.id))
          for (const ch of data.children.get(n.id) ?? []) shown.push(ch);
      }
    return {
      nodes: shown.map((n) => ({ ...n, width: n.width ?? 178 })),
      edges,
    };
  }, [data, folded]);
  async function toggle(n: TreeNode<T>) {
    if (
      !data.children.has(n.id) &&
      loadChildren &&
      n.hasChildren &&
      !loaded.has(n.id)
    ) {
      if (requests.current.has(n.id)) return;
      const c = new AbortController();
      requests.current.set(n.id, c);
      setLoading([...requests.current.keys()]);
      fail("");
      try {
        const children = await loadChildren(n, c.signal);
        if (!c.signal.aborted) {
          set((old) =>
            new Map(old).set(
              n.id,
              children.map((ch) => ({ ...ch, parentId: n.id })),
            ),
          );
          if (folded.includes(n.id)) fold(folded.filter((id) => id !== n.id));
        }
      } catch (e) {
        if (!c.signal.aborted) fail(String(e));
      } finally {
        requests.current.delete(n.id);
        if (!c.signal.aborted) setLoading([...requests.current.keys()]);
      }
    } else
      fold(
        folded.includes(n.id)
          ? folded.filter((k) => k !== n.id)
          : [...folded, n.id],
      );
  }
  if (data.invalid)
    return (
      <Notice
        error
        message="树需要唯一根节点。请检查重复标识、缺少的父节点或环路。"
      />
    );
  return (
    <>
      {error && <Notice message={error} error />}
      <Flowchart
        {...props}
        {...visible}
        layout={treeLayout}
        draggable={false}
        onSearch={(query) => {
          const n = data.all.find(
            (n) =>
              n.id === query ||
              n.label.toLowerCase().includes(query.toLowerCase()),
          );
          if (n) {
            const path = new Set<string>();
            let k = n.parentId;
            while (k) {
              path.add(k);
              k = data.byId.get(k)?.parentId;
            }
            fold(folded.filter((k) => !path.has(k)));
          }
          return n?.id;
        }}
        renderNode={(node) => {
          const n = data.byId.get(node.id)!;
          const closed = folded.includes(n.id) || !data.children.has(n.id);
          return (
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              {(data.children.has(n.id) ||
                (n.hasChildren && !loaded.has(n.id) && loadChildren)) && (
                <Button
                  className="mc-small"
                  variant="ghost"
                  aria-label={(closed ? "展开 " : "折叠 ") + n.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggle(n);
                  }}
                >
                  {loading.includes(n.id) ? "…" : closed ? "＋" : "−"}
                </Button>
              )}
              {renderNode ? (
                renderNode(n)
              ) : (
                <span className="mc-cut">
                  {n.label} {n.status}
                </span>
              )}
            </div>
          );
        }}
      />
    </>
  );
}
