import { expect, it } from "vitest";
import {
  versionLayout,
  reachable,
} from "../../packages/charts/src/version-layout";
const v = (id: string, ...parentIds: string[]) => ({
  id,
  title: id,
  parentIds,
});
it("pins existing lanes when loading both sides of a merge", () => {
  const nodes = [v("m", "l", "r"), v("l", "root"), v("r", "root"), v("root")];
  const partial = versionLayout(nodes.slice(0, 2)),
    all = versionLayout(nodes);
  expect(partial.rows.map((r) => r.lane)).toEqual(
    all.rows.slice(0, 2).map((r) => r.lane),
  );
  expect(all.rows.map((r) => r.lane)).toEqual([0, 0, 1, 0]);
  expect(partial.rows[0].rails.some((r) => r.pending)).toBe(true);
  expect(reachable("root", all.children).size).toBe(4);
});
it("never guesses unknown relationships and stops cyclic edges", () => {
  const g = versionLayout([{ id: "a", title: "a" }, v("b", "a"), v("b")]);
  expect(g.rows[0].rails).toEqual([]);
  expect(g.errors).toHaveLength(2);
});
