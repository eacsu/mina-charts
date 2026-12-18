import {
  elkInput,
  unpackLayout,
  runElk,
} from "../../packages/charts/src/elk-layout";
import { expect, it } from "vitest";
import { analyzeGraph } from "../../packages/charts/src/graph-layout";
const nodes = ["a", "b", "c"].map((id) => ({
  id,
  label: id,
  group: id === "c" ? undefined : "first",
  width: 120,
  height: 52,
}));
const edges = [
  { source: "a", target: "b" },
  { source: "b", target: "c" },
];
it("detects unsorted tasks, duplicates, missing endpoints and cycles", () => {
  expect(analyzeGraph([...nodes].reverse(), edges).order).toEqual([
    "a",
    "b",
    "c",
  ]);
  const bad = analyzeGraph(
    [...nodes, nodes[0]],
    [...edges, { source: "c", target: "a" }, { source: "d", target: "b" }],
  );
  expect(bad.cyclic).toBe(true);
  expect(bad.errors).toHaveLength(2);
});
it("keeps nested ELK nodes and routes in root coordinates", async () => {
  const out = unpackLayout(await runElk(elkInput(nodes, edges, "LR")), nodes);
  const a = out.boxes.get("a")!,
    b = out.boxes.get("b")!;
  expect(a.x).toBeGreaterThan(out.groups.get("first")!.x);
  expect(b.x).toBeGreaterThan(a.x + a.width);
  expect(out.routes.get("e0")!.points[0].x).toBeCloseTo(a.x + a.width);
  expect(out.routes.get("e1")!.points.at(-1)!.x).toBeCloseTo(
    out.boxes.get("c")!.x,
  );
});
