import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, FileBrowser, ViewSwitcher, Select } from "@eacsu/mina-ui";
import { VersionGraph, type VersionGraphProps } from "./versions.js";
import {
  FileChanges,
  VersionDetails,
  type FileChange,
} from "./version-details.js";
import type { VersionNode } from "./version-layout.js";
import { Notice, SplitHandle, useValue, useFrame } from "./workbench.js";

export type SnapshotEntry = {
  path: string;
  updatedAt?: ReactNode;
  badge?: ReactNode;
  icon?: ReactNode;
  commit?: ReactNode;
  href?: string;
} & (
  { type: "file"; size?: number; downloadHref?: string } | { type: "directory" }
);
export interface SnapshotPage {
  entries: readonly SnapshotEntry[];
  total?: number;
  cursor?: string;
}
export interface VersionExplorerProps<
  T = unknown,
> extends VersionGraphProps<T> {
  loadDetails?: (
    id: string,
    signal: AbortSignal,
  ) => Promise<Partial<VersionNode<T>>>;
  loadChanges?: (
    id: string,
    baseId: string | undefined,
    signal: AbortSignal,
  ) => Promise<readonly FileChange[]>;
  loadSnapshot?: (
    id: string,
    request: { path: string; query: string; cursor?: string },
    signal: AbortSignal,
  ) => Promise<SnapshotPage>;
  renderDetails?: (node: VersionNode<T>) => ReactNode;
  renderPreview?: (
    file: FileChange | SnapshotEntry,
    id: string,
    baseId?: string,
  ) => ReactNode;
  onOpenFile?: (
    file: FileChange | SnapshotEntry,
    id: string,
    baseId?: string,
  ) => void;
}
function useRequest<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [attempt, retry] = useState(0);
  const [state, set] = useState<{ key: string; value?: T; error?: string }>();
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    if (!key) return;
    const req = new AbortController();
    set(undefined);
    const run = loader.current;
    Promise.resolve()
      .then(() => run(req.signal))
      .then(
        (value) => {
          if (!req.signal.aborted) set({ key, value });
        },
        (e) => {
          if (!req.signal.aborted) set({ key, error: String(e) });
        },
      );
    return () => req.abort();
  }, [key, attempt]);
  const current = state?.key === key ? state : undefined;
  return {
    ...current,
    retry: () => retry((n) => n + 1),
    loading: !!key && !current,
  };
}

function Snapshot({
  id,
  load,
  open,
}: {
  id: string;
  load: NonNullable<VersionExplorerProps["loadSnapshot"]>;
  open: (file: SnapshotEntry | null) => void;
}) {
  const [path, setPath] = useState(""),
    [query, setQuery] = useState("");
  const [page, setPage] = useState<SnapshotPage>({ entries: [] });
  const request = useRequest(
    JSON.stringify([id, path, query, page.cursor]),
    (signal) => load(id, { path, query, cursor: page.cursor }, signal),
  );
  function reset() {
    setPage({ entries: [] });
    open(null);
  }
  const entries = [...page.entries, ...(request.value?.entries ?? [])];
  return (
    <FileBrowser
      path={path}
      rootLabel={id.slice(0, 9)}
      onPathChange={(v) => {
        reset();
        setQuery("");
        setPath(v);
      }}
      onOpenFile={open}
      entries={entries}
      query={query}
      onQueryChange={(v) => {
        reset();
        setQuery(v);
      }}
      total={request.value?.total}
      loading={request.loading}
      error={request.error}
      onRetry={request.retry}
      onLoadMore={
        request.value?.cursor
          ? () => setPage({ ...request.value, entries })
          : undefined
      }
    />
  );
}

function Detail<T>({
  props,
  version,
  tab,
  base,
  setBase,
  locate,
}: {
  props: VersionExplorerProps<T>;
  version: VersionNode<T>;
  tab: string;
  base?: string;
  setBase: (id: string) => void;
  locate: (id: string) => void;
}) {
  const id = version.id;
  const [file, setFile] = useState<SnapshotEntry | FileChange | null>(null);
  const info = useRequest(tab === "info" && props.loadDetails ? id : "", (s) =>
    props.loadDetails!(id, s),
  );
  const changes = useRequest(
    (tab === "changes" || (tab === "compare" && base)) && props.loadChanges
      ? JSON.stringify([id, base])
      : "",
    (s) => props.loadChanges!(id, base, s),
  );
  function open(f: typeof file) {
    setFile(f);
    if (f) props.onOpenFile?.(f, id, base);
  }
  if (tab === "info") {
    if (info.error)
      return <Notice error message={info.error} retry={info.retry} />;
    const v = { ...version, ...info.value, id };
    return info.loading ? (
      <Notice message="正在加载版本…" />
    ) : props.renderDetails ? (
      props.renderDetails(v)
    ) : (
      <VersionDetails version={v} onLocate={locate} />
    );
  }
  return (
    <div className="mc-inspect" data-preview={!!file && !!props.renderPreview}>
      <div>
        {tab === "compare" && (
          <div className="mc-tools">
            比较基准
            <Select
              label="比较基准"
              placeholder="选择另一个版本"
              value={base ?? ""}
              onValueChange={setBase}
              options={props.versions
                .filter((v) => v.id !== id)
                .map((v) => ({
                  value: v.id,
                  label: v.title + " · " + v.id.slice(0, 7),
                }))}
            />{" "}
            → {id.slice(0, 9)}
          </div>
        )}
        {tab === "snapshot" && props.loadSnapshot ? (
          <Snapshot id={id} load={props.loadSnapshot} open={open} />
        ) : changes.error ? (
          <Notice error message={changes.error} retry={changes.retry} />
        ) : changes.loading ? (
          <Notice message="正在读取文件变更…" />
        ) : changes.value ? (
          <FileChanges
            files={changes.value}
            selectedPath={file?.path}
            onSelect={open}
          />
        ) : (
          <Notice message="选择比较基准，查看两个版本间的变更" />
        )}
      </div>
      {file && props.renderPreview && (
        <aside>
          <div className="mc-tools">
            <span className="mc-cut">{file.path}</span>
            <Button variant="ghost" onClick={() => setFile(null)}>
              关闭预览
            </Button>
          </div>
          {props.renderPreview(file, id, base)}
        </aside>
      )}
    </div>
  );
}

export function VersionExplorer<T>(props: VersionExplorerProps<T>) {
  const { versions, selectedId, onSelect, currentId, height = 630 } = props;
  const [choice, pick] = useValue(selectedId, "", onSelect);
  const version =
    versions.find((v) => v.id === choice) ??
    (!choice
      ? (versions.find((v) => v.id === currentId) ?? versions[0])
      : undefined);
  const [tab, setTab] = useState("info"),
    [compare, setCompare] = useState(""),
    [split, setSplit] = useState(46);
  const [mode, setMode] = useState<"history" | "detail" | "both">("both");
  const host = useRef<HTMLDivElement>(null),
    { width } = useFrame(host);
  const narrow = width > 0 && width < 680;
  const detail = mode === "detail",
    history = mode === "history" || (narrow && !detail);
  const base =
    tab === "compare" &&
    versions.some((v) => v.id === compare && v.id !== version?.id)
      ? compare
      : undefined;
  const [note, setNote] = useState("");
  function select(id: string) {
    if (!versions.some((v) => v.id === id)) {
      setNote("父版本尚未加载");
      return;
    }
    setNote("");
    pick(id);
    setMode(narrow ? "detail" : detail ? "detail" : "both");
  }
  const tabs = [{ value: "info", label: "版本信息" }];
  if (props.loadChanges) tabs.push({ value: "changes", label: "文件变更" });
  if (props.loadSnapshot) tabs.push({ value: "snapshot", label: "文件快照" });
  if (props.loadChanges) tabs.push({ value: "compare", label: "版本比较" });
  return (
    <div
      ref={host}
      className="mc-work mc-explorer"
      style={{
        height,
        gridTemplateRows: detail
          ? "0 0 1fr"
          : history
            ? "1fr 0 auto"
            : split + "% 1px minmax(0,1fr)",
      }}
    >
      <div style={{ visibility: detail ? "hidden" : "visible" }}>
        <VersionGraph
          {...props}
          selectedId={version?.id}
          onSelect={select}
          height="100%"
        />
      </div>
      {!history && !detail ? (
        <SplitHandle
          horizontal
          label="调整版本详情高度"
          value={split}
          min={25}
          max={72}
          onChange={setSplit}
        />
      ) : (
        <div />
      )}
      <section>
        <div className="mc-tools">
          {!history && (
            <ViewSwitcher
              label="版本面板"
              items={tabs}
              value={tab}
              onValueChange={setTab}
            />
          )}
          <span className="mc-spacer">{note}</span>
          {version && (
            <Button
              variant="ghost"
              onClick={() =>
                setMode(
                  history
                    ? narrow
                      ? "detail"
                      : "both"
                    : detail
                      ? "both"
                      : "detail",
                )
              }
            >
              {history
                ? "打开详情"
                : detail
                  ? narrow
                    ? "返回历史"
                    : "还原"
                  : "扩大"}
            </Button>
          )}
          {!history && !narrow && (
            <Button variant="ghost" onClick={() => setMode("history")}>
              收起
            </Button>
          )}
        </div>
        {!history && version && (
          <div className="mc-detail-body">
            <Detail
              key={JSON.stringify([version.id, tab, base])}
              props={props}
              version={version}
              tab={tab}
              locate={select}
              base={base}
              setBase={setCompare}
            />
          </div>
        )}
      </section>
    </div>
  );
}
