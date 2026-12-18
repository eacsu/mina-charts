import { test, expect } from "@playwright/test";

test("跨月保留日期及空区间", async ({ page }) => {
  await page.goto("/#calendar");
  const chart = page.getByRole("img", { name: "每日样本数" });
  await expect(chart.getByText("01/31")).toBeVisible();
  await expect(chart.getByText("02/02")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "样本分布" }).locator("i"),
  ).toHaveCount(4);
});
