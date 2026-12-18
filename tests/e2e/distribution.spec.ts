import { test, expect } from "@playwright/test";

test("五种分类分布保留数据、数值和键盘选择，空数据可恢复", async ({ page }) => {
  await page.goto("/#distribution-donut");
  const chart = page.locator(".mc-distribution");
  for (const [kind, name] of Object.entries({
    donut: "环形图",
    pie: "饼图",
    column: "纵向柱状图",
    bar: "横向条形图",
    stacked: "百分比堆叠条形图",
  })) {
    const picker = page.getByRole("group", { name: "图表类型" }).getByRole("button", { name });
    await picker.click();
    await expect(chart).toHaveAttribute("data-kind", kind);
    await expect(picker).toHaveAttribute("aria-pressed", "true");
    await expect(chart.locator(".mc-distribution-total")).toHaveText("87运行总数");
    await expect(chart.getByRole("button")).toHaveCount(4);
    await expect(chart).not.toContainText("状态未知");
    await chart.getByRole("button", { name: "已失败 · 3 · 3.4%" }).press("Enter");
    await expect(page.locator("output")).toHaveText("已失败 · 3 次运行");
    expect(await chart.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (kind === "column" || kind === "bar") {
      const lengths = await chart
        .locator(".mc-distribution-track > span")
        .evaluateAll(
          (bars, kind) => bars.map((el) => el.getBoundingClientRect()[kind === "bar" ? "width" : "height"]),
          kind,
        );
      expect(lengths[3] / lengths[0]).toBeCloseTo(3 / 64, 3);
    }
  }
  const segments = chart.locator(".mc-distribution-plot > span");
  await segments.nth(1).hover();
  await expect(chart.getByRole("tooltip")).toContainText("运行中 · 14 · 16.1%");
  await segments.nth(1).click();
  await expect(page.locator("output")).toHaveText("运行中 · 14 次运行");
  await page.getByLabel("空数据").check();
  await expect(chart).toHaveText("暂无数据");
  await page.getByLabel("空数据").uncheck();
  await expect(segments).toHaveCount(4);
});

test("扇区和图例联动，点击、悬停和主题切换", async ({ page }) => {
  await page.goto("/#distribution-donut");
  const svg = page.locator(".mc-distribution-plot svg");
  const first = svg.locator("path").first();
  await expect(first).toBeVisible();
  const fill = await first.evaluate((el) => getComputedStyle(el).fill);
  const rect = (await svg.boundingBox())!;
  const point = { x: rect.width * 0.92, y: rect.height / 2 };
  await svg.hover({ position: point });
  await expect(page.getByRole("tooltip")).toContainText("已完成 · 64 · 73.6%");
  await svg.click({ position: point });
  await expect(page.locator("output")).toHaveText("已完成 · 64 次运行");
  await page.getByRole("button", { name: /^已失败 ·/ }).hover();
  await expect(svg.locator("g[data-muted=true]")).toHaveCount(3);
  await page.locator('button[aria-label^="主题偏好"]').first().click();
  await expect(first).not.toHaveCSS("fill", fill);
});
