import { useState, useMemo } from "react";
import { Button, Select } from "@eacsu/mina-ui";
import { DagGraph } from "./diagram.js";
import { analyzeGraph } from "./graph-layout.js";
import { asObject } from "./run-visual-data.js";
function items(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function graphField(value: unknown) {
  if (value == null || value === "") return "—";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function ModelGraph({
  nodes: input,
  edges: connections,
  modelDetail = true,
  createLayoutWorker,
  onSelect,
}: {
  nodes: unknown[];
  edges: unknown[];
  modelDetail?: boolean;
  createLayoutWorker?: () => Worker;
  onSelect?: (id: string) => void;
}) {
  const [selected, setSelected] = useState("");
  const [focus, setFocus] = useState<string>();
  const [page, setPage] = useState(0);
  const [local, setLocal] = useState(false);
  function select(id: string) {
    setSelected(id);
    onSelect?.(id);
    if (!id) {
      setLocal(false);
      setFocus(undefined);
    }
  }
  const { nodes, titles, edges, diagram, index, groups } = useMemo(() => {
    const nodes = input
      .map((value) => asObject(value))
      .filter((node) => node.id !== undefined);
    const titles = new Map(
      nodes.map((node) => [
        String(node.id),
        String(node.name || node.class_name || node.id),
      ]),
    );
    const edges = connections
      .map(items)
      .filter((e) => e.length === 2)
      .map(([a, b]) => ({ source: String(a), target: String(b) }));
    const diagram = nodes.map((n, i) => {
      const id = String(n.id);
      const group =
        String(
          n.group ??
            n.module ??
            (nodes.length > 100
              ? "层 " +
                (Math.floor(i / 32) * 32 + 1) +
                "–" +
                Math.min(nodes.length, (Math.floor(i / 32) + 1) * 32)
              : ""),
        ) || undefined;
      return {
        id,
        label: titles.get(id)!,
        group,
        description: [
          n.class_name,
          n.output_shape && graphField(n.output_shape),
        ]
          .filter(Boolean)
          .join(" · "),
        data: n,
      };
    });
    return {
      nodes,
      titles,
      edges,
      diagram,
      index: analyzeGraph(diagram, edges),
      groups: [...new Set(diagram.flatMap((n) => (n.group ? [n.group] : [])))],
    };
  }, [input, connections]);
  const [expanded, expand] = useState<string[]>();
  const subset = useMemo(() => {
    if (!local || !selected) return { nodes: diagram, edges };
    const ids = new Set([
      selected,
      ...(index.parents.get(selected) ?? []),
      ...(index.children.get(selected) ?? []),
    ]);
    return {
      nodes: diagram.filter((n) => ids.has(n.id)),
      edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
    };
  }, [local, selected, index, diagram, edges]);
  const related = (id: string, map: Map<string, string[]>) =>
    map
      .get(id)
      ?.map((k) => titles.get(k) || k)
      .join("、") || "—";
  if (!nodes.length) return <p role="status">此模型结构没有节点。</p>;
  const details = nodes.find((node) => String(node.id) === selected);
  return (
    <>
      <div className="run-visual-controls">
        <Select
          label="查阅节点"
          value={selected || "__all__"}
          onValueChange={(v) => {
            if (v === "__all__") {
              select("");
              return;
            }
            const group = index.byId.get(v)?.group;
            if (group)
              expand(
                (expanded ?? (nodes.length > 100 ? groups : [])).filter(
                  (k) => k !== group,
                ),
              );
            setFocus(v);
            select(v);
          }}
          options={[
            { value: "__all__", label: "全部节点" },
            ...Array.from(titles, ([value, label]) => ({ value, label })),
          ]}
        />
        <span>
          {nodes.length} 个节点 · {edges.length} 条连接
        </span>
      </div>
      <DagGraph
        {...subset}
        createLayoutWorker={createLayoutWorker}
        focusId={focus === selected ? focus : undefined}
        selectedIds={selected ? [selected] : []}
        onSelectionChange={(ids) => select(ids.at(-1) ?? "")}
        draggable={false}
        collapsedGroups={
          local ? [] : (expanded ?? (nodes.length > 100 ? groups : []))
        }
        onCollapsedChange={expand}
        renderDetails={() => null}
      />
      {details ? (
        <div className="run-graph-detail">
          <Button onClick={() => select("")}>返回全部节点</Button>{" "}
          <Button onClick={() => setLocal(!local)}>
            {local ? "完整结构" : "局部结构"}
          </Button>
          <dl>
            {Object.entries(details).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>
                  {typeof value === "object"
                    ? JSON.stringify(value)
                    : String(value)}
                </dd>
              </div>
            ))}
          </dl>
          <p>
            上游：
            {related(selected, index.parents)}
          </p>
          <p>下游：{related(selected, index.children)}</p>
        </div>
      ) : (
        <>
          {nodes.length > 100 && (
            <div className="mc-tools">
              <Button disabled={page === 0} onClick={() => setPage(page - 1)}>
                上一页
              </Button>
              第 {page + 1} 页
              <Button
                disabled={(page + 1) * 100 >= nodes.length}
                onClick={() => setPage(page + 1)}
              >
                下一页
              </Button>
            </div>
          )}
          <div
            className="run-table-scroll run-graph-nodes"
            role="region"
            aria-label="模型节点"
            tabIndex={0}
          >
            <table className="run-value-table">
              <thead>
                <tr>
                  <th scope="col">{modelDetail ? "名称" : "节点"}</th>
                  <th scope="col">类型</th>
                  {modelDetail && (
                    <>
                      <th scope="col">参数量</th>
                      <th scope="col">输出形状</th>
                    </>
                  )}
                  <th scope="col">下游</th>
                </tr>
              </thead>
              <tbody>
                {nodes.slice(page * 100, page * 100 + 100).map((node) => (
                  <tr key={String(node.id)}>
                    <th scope="row">{titles.get(String(node.id))}</th>
                    <td>{String(node.class_name ?? "—")}</td>
                    {modelDetail && (
                      <>
                        <td>{graphField(node.num_parameters)}</td>
                        <td>{graphField(node.output_shape)}</td>
                      </>
                    )}
                    <td>{related(String(node.id), index.children)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
