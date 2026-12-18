import { it, expect } from "vitest";
import {
  timeScale,
  timeTicksFor,
  arrangeIntervals,
  criticalPath,
} from "../../packages/charts/src/time-scale";
it("maps millisecond and multi-year domains without losing offsets", () => {
  const v = { start: 1700000000000, end: 1700000000020 };
  const scale = timeScale(v, 490);
  expect(scale.time(scale.x(v.start + 2))).toBe(v.start + 2);
  expect(timeTicksFor(v, 800, "utc").length).toBeGreaterThan(2);
  expect(
    timeTicksFor({ start: 0, end: 1e12 }, 500, "local").length,
  ).toBeLessThan(12);
  expect(() => timeScale(v, 0)).toThrow();
});
it("reuses adjacent lanes without overlap", () => {
  const items = Array.from({ length: 10000 }, (_, i) => ({
    start: i,
    end: i + 15,
  }));
  expect(arrangeIntervals(items).count).toBe(15);
});
it("computes the longest dependency chain or reports invalid links", () => {
  const tasks = [
    { id: "a", start: 0, end: 2 },
    { id: "b", start: 0, end: 3 },
    { id: "c", start: 4, end: 8, dependsOn: ["a", "b"] },
  ];
  expect(criticalPath(tasks).ids).toEqual(["b", "c"]);
  expect(
    criticalPath([{ ...tasks[0], dependsOn: ["c"] }, ...tasks.slice(1)]).error,
  ).toContain("循环");
  expect(criticalPath(tasks.slice(1)).error).toContain("缺少");
});
it("does not count a project's summary span as its longest task", () => {
  expect(
    criticalPath([
      { id: "all", start: 0, end: 100 },
      { id: "work", parentId: "all", start: 2, end: 62 },
      {
        id: "publish",
        parentId: "all",
        start: 100,
        dependsOn: ["work"],
        milestone: true,
      },
    ]).ids,
  ).toEqual(["work", "publish"]);
});
