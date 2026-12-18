import { type ReactNode } from "react";
import { Button } from "@eacsu/mina-ui";
import { Notice } from "./workbench.js";
import type { VersionNode } from "./version-layout.js";
export interface FileChange {
  path: string;
  previousPath?: string;
  kind: "added" | "modified" | "deleted" | "renamed";
  size?: number;
  additions?: number;
  deletions?: number;
}
const kinds = {
  added: "新增",
  modified: "修改",
  deleted: "删除",
  renamed: "重命名",
};
export function FileChanges({
  files,
  selectedPath,
  onSelect,
}: {
  files: readonly FileChange[];
  selectedPath?: string;
  onSelect?: (file: FileChange) => void;
}) {
  if (!files.length) return <Notice message="没有文件变更" />;
  return (
    <section className="mc-work mc-files">
      <div className="mc-tools">
        {files.length} 个文件 ·{" "}
        {Object.entries(kinds)
          .map(
            ([kind, name]) =>
              name + " " + files.filter((f) => f.kind === kind).length,
          )
          .join(" / ")}
      </div>
      {files.map((f) => (
        <Button
          variant="ghost"
          key={f.path}
          selected={selectedPath === f.path}
          onClick={() => onSelect?.(f)}
        >
          <span data-kind={f.kind}>{kinds[f.kind]}</span>
          <span className="mc-cut" title={f.path}>
            {f.previousPath && f.previousPath + " → "}
            {f.path}
          </span>
          <small>
            {f.additions != null && "+" + f.additions + " "}
            {f.deletions != null && "−" + f.deletions + " "}
            {f.size != null && f.size.toLocaleString() + " B"}
          </small>
        </Button>
      ))}
    </section>
  );
}
export function VersionDetails<T>({
  version: v,
  children,
  onLocate,
}: {
  version: VersionNode<T>;
  children?: ReactNode;
  onLocate?: (id: string) => void;
}) {
  return (
    <section className="mc-work">
      <dl className="mc-detail">
        <dt>版本</dt>
        <dd>
          {v.title} · <code>{v.id}</code>
        </dd>
        <dt>作者</dt>
        <dd>
          {v.author ?? "—"}{" "}
          {v.timestamp != null && new Date(v.timestamp).toLocaleString()}
        </dd>
        <dt>父版本</dt>
        <dd>
          {v.parentIds === undefined
            ? "未知"
            : v.parentIds.length
              ? v.parentIds.map((id) =>
                  onLocate ? (
                    <Button
                      key={id}
                      variant="ghost"
                      className="mc-small"
                      onClick={() => onLocate(id)}
                    >
                      {id}
                    </Button>
                  ) : (
                    id + " "
                  ),
                )
              : "根版本"}
        </dd>
        <dt>分支与标签</dt>
        <dd>
          {[...(v.branches ?? []), ...(v.tags ?? []), v.special]
            .filter(Boolean)
            .join(" · ") || "—"}
        </dd>
        <dt>说明</dt>
        <dd>{v.description ?? "—"}</dd>
      </dl>
      {children}
    </section>
  );
}
