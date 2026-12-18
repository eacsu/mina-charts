// Run after pnpm build. Report measured samples rather than machine-specific limits.
import { versionLayout } from "../packages/charts/dist/version-layout.js";
import { arrangeIntervals } from "../packages/charts/dist/time-scale.js";
import {
  elkInput,
  runElk,
  unpackLayout,
} from "../packages/charts/dist/elk-layout.js";
import { strict as assert } from "node:assert";
async function sample(name, fn) {
  const times = [];
  for (let i = 0; i < 4; i++) {
    const start = performance.now();
    await fn();
    times.push(performance.now() - start);
  }
  const [first, ...warm] = times;
  console.log(
    name,
    "first",
    first.toFixed(2),
    "ms, median of 3 warm runs",
    warm.sort((a, b) => a - b)[1].toFixed(2),
    "ms",
  );
}
for (const n of [100, 1000, 5000]) {
  const data = Array.from({ length: n }, (_, i) => ({
    id: String(i),
    title: "commit " + i,
    parentIds:
      i === n - 1
        ? []
        : i % 10 === 0
          ? [String(i + 1), String(i + 2)]
          : [String(Math.min(n - 1, i + 2))],
  }));
  await sample("history " + n, () =>
    assert.equal(versionLayout(data).rows.length, n),
  );
}
for (const n of [1000, 10000]) {
  const data = Array.from({ length: n }, (_, i) => ({
    start: (i * 10) % 997,
    end: ((i * 10) % 997) + 55,
  }));
  await sample("intervals " + n, () =>
    assert.equal(arrangeIntervals(data).entries.length, n),
  );
}
for (const n of [50, 200, 1000]) {
  const nodes = Array.from({ length: n }, (_, i) => ({
    id: String(i),
    label: "layer " + i,
    width: 148,
    height: 48,
  }));
  const edges = nodes
    .slice(1)
    .map((node, i) => ({ source: String(i), target: node.id }));
  await sample("ELK chain " + n, async () => {
    const out = unpackLayout(await runElk(elkInput(nodes, edges, "LR")), nodes);
    assert.equal(out.boxes.size, n);
    assert.equal(out.routes.size, n - 1);
  });
}
