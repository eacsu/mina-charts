import { expect, test, type Locator, type Page } from "@playwright/test";

async function selectRange(page: Page, chart: Locator, start: number, end: number, cancel = false) {
  const target = chart.locator(".chart-zoom-target");
  await expect(target).toBeVisible();
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * start, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * end, y, { steps: 4 });
  const selection = chart.locator(".chart-zoom-selection");
  await expect(selection).toHaveCount(1);
  expect((await selection.boundingBox())!.height).toBeCloseTo(box.height, 1);
  await expect(chart.locator(".recharts-tooltip-wrapper").first()).toBeHidden();
  await expect(page.locator("[data-mc-lifted]")).toHaveCount(0);
  if (cancel) await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(selection).toHaveCount(0);
}

test("框选只缩放当前面板，支持反选、连续放大和两种重置", async ({ page }) => {
  await page.goto("/#board");
  const cards = page.locator("[data-panel-card]");
  const card = cards.first();
  const reset = card.getByRole("button", { name: "重置缩放" });
  const ticks = (item: Locator) => item.locator(".recharts-cartesian-axis-tick-label text");
  await expect(ticks(card).first()).toHaveText("0");
  await expect(ticks(cards.nth(1)).first()).toBeVisible();
  const before = await ticks(card).allTextContents();
  const neighbor = await ticks(cards.nth(1)).allTextContents();
  await selectRange(page, card, 0.8, 0.2);
  await expect(reset).toBeVisible();
  await expect(ticks(card).first()).not.toHaveText("0");
  const first = Number(await ticks(card).first().textContent());
  expect(first).toBeGreaterThan(20);
  await expect(ticks(cards.nth(1))).toHaveText(neighbor);
  await selectRange(page, card, 0.3, 0.65);
  await expect.poll(async () => Number(await ticks(card).first().textContent())).toBeGreaterThan(first);
  await selectRange(page, card, 0.2, 0.7, true);
  await expect(reset).toBeVisible();
  await card.locator(".chart-zoom-target").click();
  await expect(ticks(card)).toHaveText(before);
  await expect(reset).toBeHidden();
  await selectRange(page, card, 0.2, 0.6);
  await reset.click();
  await expect(ticks(card)).toHaveText(before);
  expect(await page.evaluate(() => localStorage.getItem("charts:layout"))).toBeNull();
});

test("全屏框选可取消，微小移动不会缩放", async ({ page }) => {
  await page.goto("/#board");
  await page.getByLabel("全屏查看 train/loss").click();
  const chart = page.getByRole("dialog", { name: "train/loss" });
  const reset = chart.getByRole("button", { name: "重置缩放" });
  await selectRange(page, chart, 0.3, 0.8, true);
  await expect(chart).toBeVisible();
  await expect(reset).toHaveCount(0);
  await selectRange(page, chart, 0.3, 0.302);
  await expect(reset).toHaveCount(0);
  await selectRange(page, chart, 0.4, 0.8);
  await reset.click();
  await expect(reset).toHaveCount(0);
});

test("训练曲线和独立折线图均支持横向框选", async ({ page }) => {
  for (const slug of ["metrics", "line"]) {
    await page.goto("/#" + slug);
    await expect(page.locator("h1")).toHaveText(slug === "metrics" ? "训练曲线" : "折线图");
    const chart = page.locator(".preview");
    await selectRange(page, chart, 0.15, 0.85);
    const reset = chart.getByRole("button", { name: "重置缩放" });
    await reset.click();
    await expect(reset).toBeHidden();
  }
});

test("对数轴和隐藏序列下，放大与恢复保留原始曲线开关", async ({ page }) => {
  await page.goto("/#metrics");
  const chart = page.locator(".native-metric-panel");
  await page.getByText("对数轴", { exact: true }).click();
  const curves = chart.locator(".recharts-line-curve");
  await expect(curves).toHaveCount(6);
  const legend = chart.locator(".chart-legend li").first();
  await legend.click();
  await expect(curves).toHaveCount(4);
  await selectRange(page, chart, 0.25, 0.7);
  const reset = chart.getByRole("button", { name: "重置缩放" });
  await expect(reset).toBeVisible();
  await expect(curves).toHaveCount(4);
  await page.getByText("原始曲线", { exact: true }).click();
  await expect(curves).toHaveCount(2);
  await reset.click();
  await expect(legend).toHaveAttribute("aria-pressed", "false");
  await expect(curves).toHaveCount(2);
});
