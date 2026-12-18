import { expect, it } from "vitest";
import { distributionData } from "@eacsu/mina-charts/core";

const item = (value: number, i: number) => ({ id: String(i), label: "分类 " + i, value });

it("占比按总数计算，条形长度按最大值计算，零值不占位", () => {
  const data = [84, 0, 3].map(item);
  const { total, items } = distributionData(data);
  expect(total).toBe(87);
  expect(items.map((d) => d.id)).toEqual(["0", "2"]);
  expect(items[0]).toMatchObject({ start: 0, end: 84 / 87, relative: 1 });
  expect(items[1]).toMatchObject({ start: items[0].end, end: 1, share: 3 / 87, relative: 3 / 84 });
  expect(items[1].color).toBe(distributionData([84, 1, 3].map(item)).items[2].color);
});

it("单项占满整图，保留宿主颜色，忽略无效值", () => {
  expect(distributionData([{ ...item(0.3, 0), color: "var(--good)" }]).items[0]).toMatchObject({
    start: 0, end: 1, share: 1, relative: 1, color: "var(--good)",
  });
  for (const values of [[], [0], [-1, NaN, Infinity], [1e308, 1e308]]) {
    expect(distributionData(values.map(item))).toEqual({ total: 0, items: [] });
  }
});

it("抽样占比按完整样本量显示，缺失值不会增加已知类别的份额", () => {
  const data = [4, 6].map(item);
  expect(distributionData(data, 20).items.map(d => d.share)).toEqual([0.2, 0.3]);
  expect(distributionData(data, 3).total).toBe(10);
});
