import { paletteStroke } from "./colors.js";

export interface DistributionItem {
  id: string;
  label: string;
  value: number;
  color?: string;
}

export function distributionData(data: readonly DistributionItem[], population?: number) {
  let total = 0;
  let maximum = 0;
  const positive = data.flatMap((item, index) => {
    if (!Number.isFinite(item.value) || item.value <= 0) return [];
    total += item.value;
    maximum = Math.max(maximum, item.value);
    return [{ ...item, color: item.color ?? paletteStroke(index) }];
  });
  if (!Number.isFinite(total)) return { total: 0, items: [] };
  if (population != null && Number.isFinite(population) && population > total) total = population;
  let sum = 0;
  const items = positive.map((item) => {
    const start = sum / total;
    sum += item.value;
    return { ...item, start, end: sum / total, share: item.value / total, relative: item.value / maximum };
  });
  return { total, items };
}
