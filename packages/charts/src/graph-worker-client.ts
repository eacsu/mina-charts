import type { ElkNode } from "elkjs/lib/elk-api.js";
import { runElk } from "./elk-layout.js";
export function layoutInWorker(
  input: ElkNode,
  signal: AbortSignal,
  createWorker: () => Worker,
): Promise<ElkNode> {
  if (typeof Worker === "undefined") return runElk(input);
  return new Promise((resolve, reject) => {
    const worker = createWorker();
    function dispose() {
      worker.terminate();
      signal.removeEventListener("abort", abort);
    }
    function abort() {
      dispose();
      reject(signal.reason);
    }
    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = (e) => {
      dispose();
      reject(Error(e.message || "无法启动布局线程"));
    };
    worker.onmessage = ({ data }) => {
      dispose();
      if (data.error) reject(Error(data.error));
      else resolve(data.result);
    };
    worker.postMessage(input);
  });
}
