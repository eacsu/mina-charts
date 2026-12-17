import { createContext, useContext, useEffect, useState } from "react";
import { chartSources, type VisualPanel, type ChartSettings } from "./charts/model.js";
import type { Run, RawSeries } from "./charts/data.js";
import type { SeriesQueue } from "./queue.js";
export interface DashboardData {
  raw?: RawSeries[];
  queue?: SeriesQueue;
  revision?: number;
  /** Host key for distinguishing runs from different datasets. Defaults to the run ID. */
  sourceKey?: (run: Run) => string;
  /** A source revision changes when its history is replaced. */
  revisionForRun?: (run: Run) => number;
  refresh?: number;
}
export const DataContext = createContext<DashboardData>({});
const visible = () => true;
export function usePanelData(
  panel: VisualPanel,
  runs: Run[],
  settings: ChartSettings,
  fixed?: RawSeries[],
  enabled = true,
  priority = visible,
) {
  const { raw, queue, revision = 0, sourceKey, revisionForRun, refresh } = useContext(DataContext);
  let metrics: string[] = [];
  let error = "";
  try {
    metrics = chartSources(panel, settings);
  } catch (e) {
    error = String(e);
  }
  const request = JSON.stringify(
    runs.flatMap((run) => metrics.map((metric) => ({
      runId: run.id, source: sourceKey?.(run) ?? run.id, metric, revision: revisionForRun?.(run) ?? revision,
    }))),
  );
  const values = fixed ?? raw;
  const [state, setState] = useState<{
    request: string;
    queue: SeriesQueue;
    raw: RawSeries[];
    error: string;
  }>();
  useEffect(() => {
    if (!enabled || !queue || values) return;
    const controller = new AbortController();
    const requests: (Parameters<SeriesQueue["read"]>[0] & { runId: string })[] = JSON.parse(request);
    void Promise.allSettled(
      requests.map(async (item) => ({
        run_id: item.runId,
        metric: item.metric,
        points: await queue.read(item, controller.signal, priority()),
      })),
    ).then((results) => {
      if (!controller.signal.aborted)
        setState({
          queue,
          request,
          raw: results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])),
          error: results.some((r) => r.status === "rejected") ? "部分曲线暂时不可用" : "",
        });
    });
    return () => controller.abort();
  }, [enabled, queue, values, request, priority, refresh]);
  const result = state?.request === request && state.queue === queue ? state : undefined;
  return {
    raw:
      values?.filter((v) => metrics.includes(v.metric) && runs.some((run) => run.id === v.run_id)) ??
      result?.raw ??
      [],
    loading: !!queue && !values && !result,
    error: error || (values ? "" : (result?.error ?? "")),
  };
}
