import * as graph from "./diagram.js";
import { ModelGraph as Model } from "./model-graph.js";
export * from "./diagram.js";
export * from "./tree.js";

// Keep worker assets out of consumers importing only the root statistics API.
function createLayoutWorker() {
  return new Worker(new URL("./elk-worker.js", import.meta.url), {
    type: "module",
  });
}
export function Flowchart<T>(props: graph.GraphProps<T>) {
  return <graph.Flowchart createLayoutWorker={createLayoutWorker} {...props} />;
}
export function DagGraph<T>(props: graph.GraphProps<T>) {
  return <graph.DagGraph createLayoutWorker={createLayoutWorker} {...props} />;
}
export function ModelGraph(props: Parameters<typeof Model>[0]) {
  return <Model createLayoutWorker={createLayoutWorker} {...props} />;
}
