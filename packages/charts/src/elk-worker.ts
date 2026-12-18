import Constructor from "elkjs/lib/elk.bundled.js";
import type { ELK } from "elkjs/lib/elk-api.js";
// Keep this worker self-contained for hosts using Vite's default IIFE output.
const elk = new (Constructor as unknown as new () => ELK)();
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ result: await elk.layout(data) });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
