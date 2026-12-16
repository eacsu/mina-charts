import { useState } from "react";
import { asObject } from "./run-visual-data.js";
function items(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function ModelDiagram({
  titles,
  edges,
  onSelect,
}: {
  titles: Map<string, string>;
  edges: string[][];
  onSelect: (id: string) => void;
}) {
  const ids = [...titles.keys()];
  if (!ids.length || ids.length > 40) return null;
  const remaining = new Set(ids);
  const positions = new Map<string, [number, number]>();
  const edgesByTarget = new Map<string, string[]>();
  for (const [from, to] of edges) {
    const parents = edgesByTarget.get(to) ?? [];
    parents.push(from);
    edgesByTarget.set(to, parents);
  }
  let height = 58;
  let column = 0;
  while (remaining.size) {
    const ready = [...remaining].filter((id) => !edgesByTarget.get(id)?.some((node) => remaining.has(node)));
    const layer = ready.length ? ready : [...remaining];
    layer.forEach((id, row) => {
      positions.set(id, [12 + column * 154, 12 + row * 43]);
      remaining.delete(id);
    });
    height = Math.max(height, 12 + layer.length * 43);
    column++;
  }
  return (
    <div className="run-table-scroll run-graph-diagram" tabIndex={0}>
      <svg width={column * 154 + 12} height={height} role="group" aria-label="模型节点连接图">
        {edges.map(([from, to], i) => {
          const start = positions.get(from);
          const end = positions.get(to);
          return start && end ? (
            <path
              key={i}
              d={`M${start[0] + 126} ${start[1] + 16} H${(start[0] + end[0] + 126) / 2} V${end[1] + 16} H${end[0]}`}
              stroke="var(--mc-accent-strong)"
              fill="none"
            />
          ) : null;
        })}
        {ids.map((id) => {
          const [x, y] = positions.get(id)!;
          const title = titles.get(id) ?? id;
          return (
            <g
              key={id}
              role="button"
              tabIndex={0}
              aria-label={"查阅 " + title}
              onClick={() => onSelect(id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(id);
                }
              }}
              transform={`translate(${x},${y})`}
            >
              <title>{title}</title>
              <rect width="126" height="32" rx="5" fill="var(--mc-surface)" stroke="var(--mc-border)" />
              <text x="8" y="20" fill="var(--mc-text-primary)" fontSize="11">
                {title.length > 17 ? title.slice(0, 16) + "…" : title}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function graphField(value: unknown) {
  if (value == null || value === "") return "—";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function ModelGraph({
  nodes: input,
  edges: connections,
  modelDetail = true,
}: {
  nodes: unknown[];
  edges: unknown[];
  modelDetail?: boolean;
}) {
  const graph = { nodes: input, edges: connections };
  const [selected, setSelected] = useState("");
  const nodes = graph.nodes.map((value) => asObject(value)).filter((node) => node.id !== undefined);
  if (!nodes.length)
    return (
      <p className="notice" role="status">
        此模型结构没有节点。
      </p>
    );
  const titles = new Map(
    nodes.map((node) => [String(node.id), String(node.name || node.class_name || node.id)]),
  );
  const edges = graph.edges
    .map(items)
    .filter((edge) => edge.length === 2)
    .map((edge) => edge.map(String));
  const details = nodes.find((node) => String(node.id) === selected);
  return (
    <>
      <div className="run-visual-controls">
        <label>
          查阅节点
          <select value={selected} onChange={(event) => setSelected(event.target.value)}>
            <option value="">全部节点</option>
            {nodes.map((node) => (
              <option key={String(node.id)} value={String(node.id)}>
                {titles.get(String(node.id))}
              </option>
            ))}
          </select>
        </label>
        <span>
          {nodes.length} 个节点 · {edges.length} 条连接
        </span>
      </div>
      {details ? (
        <div className="run-graph-detail">
          <button type="button" onClick={() => setSelected("")}>
            返回全部节点
          </button>
          <dl>
            {Object.entries(details)
              .filter(([key]) =>
                ["name", "class_name", "size", "num_parameters", "output_shape"].includes(key),
              )
              .map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{typeof value === "object" ? JSON.stringify(value) : String(value)}</dd>
                </div>
              ))}
          </dl>
          <p>
            上游：
            {edges
              .filter(([, to]) => to === selected)
              .map(([from]) => titles.get(from) || from)
              .join("、") || "—"}
          </p>
          <p>
            下游：
            {edges
              .filter(([from]) => from === selected)
              .map(([, to]) => titles.get(to) || to)
              .join("、") || "—"}
          </p>
        </div>
      ) : (
        <>
          <ModelDiagram titles={titles} edges={edges} onSelect={setSelected} />
          <div className="run-table-scroll run-graph-nodes" role="region" aria-label="模型节点" tabIndex={0}>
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
                {nodes.map((node) => (
                  <tr key={String(node.id)}>
                    <th scope="row">{titles.get(String(node.id))}</th>
                    <td>{String(node.class_name ?? "—")}</td>
                    {modelDetail && (
                      <>
                        <td>{graphField(node.num_parameters)}</td>
                        <td>{graphField(node.output_shape)}</td>
                      </>
                    )}
                    <td>
                      {edges
                        .filter(([from]) => from === String(node.id))
                        .map(([, to]) => titles.get(to) || to)
                        .join("、") || "—"}
                    </td>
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
