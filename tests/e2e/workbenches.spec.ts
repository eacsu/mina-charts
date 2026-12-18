import { test, expect } from "@playwright/test";

test("版本轨道分页与版本详情、历史快照和比较联动", async ({ page }, info) => {
  await page.goto("/#versions");
  await expect(page.locator("tr[data-version]")).toHaveCount(5);
  const tracks = page.locator(".mc-rail svg");
  const before = await tracks.evaluateAll((rows) =>
    rows.map((r) => r.querySelector("circle")!.getAttribute("cx")),
  );
  await page.getByRole("button", { name: "加载更多" }).click();
  await expect(tracks).toHaveCount(8);
  expect(
    await tracks.evaluateAll((rows) =>
      rows.slice(0, 5).map((r) => r.querySelector("circle")!.getAttribute("cx")),
    ),
  ).toEqual(before);
  await page.getByText("关系未知", { exact: true }).click();
  await expect(page.locator(".mc-rail path")).toHaveCount(0);
  await page.getByText("5,000 个版本", { exact: true }).click();
  await page.getByRole("button", { name: "当前版本" }).click();
  await expect(page.locator("tr[data-version='rev-3200']")).toHaveAttribute("aria-selected", "true");
  expect(await page.locator("tr[data-version]").count()).toBeLessThan(35);
  await page.goto("/#explorer");
  await page.getByRole("button", { name: "合并人工复核和自动清洗" }).click();
  await expect(page.locator(".mc-detail")).toContainText("29113d57");
  await page.getByText("文件快照", { exact: true }).click();
  await page.getByText("data", { exact: true }).click();
  await page.getByText("train.flac", { exact: true }).click();
  await expect(page.locator(".mc-inspect aside")).toContainText("24 kHz");
  await page.getByText("版本比较", { exact: true }).click();
  await page.getByRole("combobox", { name: "比较基准" }).click();
  await page.getByRole("option", { name: /建立音频质量基线/ }).click();
  await expect(page.locator(".mc-files")).toContainText("重命名 1");
  if (info.project.name === "mobile") {
    await page.getByText("返回历史", { exact: true }).click();
    await expect(page.locator(".mc-history-scroll")).toBeVisible();
  } else {
    const divider = page.getByRole("separator", { name: "调整版本详情高度" });
    await divider.press("ArrowDown");
    await expect(divider).toHaveAttribute("aria-valuenow", "49");
  }
});

test("关系图异常诊断、节点拖动、深层树定位和大型模型", async ({ page }) => {
  await page.goto("/#pipeline");
  await page.getByText("模拟循环依赖").click();
  await expect(page.getByText(/存在循环依赖/)).toBeVisible();
  await page.goto("/#flowchart");
  const source = page.getByRole("button", { name: "查阅 人工复核" });
  await source.scrollIntoViewIfNeeded();
  const b = (await source.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + 45 + b.width / 2, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByText("恢复布局")).toBeVisible();
  await page.goto("/#tree");
  await page.getByRole("button", { name: "展开 验证集" }).click();
  await expect(page.getByText("公开评测")).toBeVisible();
  await page.getByRole("button", { name: "折叠 训练集" }).click();
  await expect(page.getByRole("button", { name: "查阅 地方方言" })).toHaveCount(0);
  await page.getByLabel("搜索节点").fill("地方方言");
  await page.getByLabel("搜索节点").press("Enter");
  await expect(page.getByRole("button", { name: "查阅 地方方言" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "10,000 个分类" }).click();
  await page.getByLabel("搜索节点").fill("node-9999");
  await page.getByLabel("搜索节点").press("Enter");
  await expect(page.getByRole("button", { name: "查阅 分类 9999", exact: true })).toBeVisible();
  expect(await page.locator(".mc-graph-node").count()).toBeLessThan(100);
  await page.goto("/#large-model");
  await page.getByLabel("搜索节点").fill("encoder.120");
  await page.getByLabel("搜索节点").press("Enter");
  await expect(page.getByRole("button", { name: "查阅 encoder.120", exact: true })).toBeVisible({
    timeout: 15000,
  });
  await page.getByText("局部结构").click();
  await expect(page.getByText("3 节点 · 2 连接")).toBeVisible();
});

test("Agent 选择双向联动、甘特图对齐与一万任务虚拟滚动", async ({ page }) => {
  await page.goto("/#agents");
  await page.locator(".mc-event").filter({ hasText: "查找调用位置" }).click();
  await expect(page.getByRole("button", { name: "查阅 查找调用位置" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "查阅 提交答复" }).click();
  await expect(page.locator(".mc-event").filter({ hasText: "提交答复" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goto("/#gpu");
  await page.getByText(/测试 10,000/).click();
  const body = page.locator(".mc-time-body");
  await body.evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
  await expect.poll(() => page.locator(".mc-track-name").first().innerText()).not.toContain("GPU 0");
  const names = page.locator(".mc-track-name");
  expect(await names.count()).toBeLessThan(40);
  const top = (await names.first().boundingBox())!.y;
  expect((await page.locator(".mc-track").first().boundingBox())!.y).toBeCloseTo(top, 0);
  await page.goto("/#project");
  await expect(page.locator(".mc-track-area svg path").nth(1)).toBeAttached();
  await expect(page.locator(".mc-event[data-critical=true]")).toHaveCount(5);
  await page.getByRole("button", { name: "切换 语音平台交付" }).click();
  await expect(page.locator(".mc-track-name")).toHaveCount(1);
  await page.goto("/#timeline");
  await page.getByText("框选范围").click();
  const area = page.locator(".mc-track-area");
  await area.scrollIntoViewIfNeeded();
  const rect = (await area.boundingBox())!;
  const before = await page.locator(".mc-graph-info").textContent();
  await page.mouse.move(rect.x + rect.width * 0.1, rect.y + 3);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.7, rect.y + 3, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator(".mc-graph-info")).not.toHaveText(before!);
  await page.getByText("同步第二条时间轴").click();
  await page.getByLabel("放大时间轴").first().click();
  const footers = page.locator(".mc-graph-info");
  await expect(footers).toHaveCount(2);
  expect(await footers.first().textContent()).toEqual(await footers.last().textContent());
});

test("Mermaid 九类模板、错误恢复、敏感输入、主题与 SVG", async ({ page }) => {
  test.setTimeout(85000);
  await page.goto("/#mermaid-lab");
  const image = page.getByRole("img", { name: "Mermaid 图形" });
  async function loaded(previous: string | null) {
    await expect(image).toBeAttached({ timeout: 14000 });
    await expect(image).not.toHaveAttribute("src", previous ?? "", { timeout: 14000 });
    await image.evaluate((node) => (node as HTMLImageElement).decode());
  }
  await loaded(null);
  for (const name of [
    "时序图",
    "类图",
    "状态图",
    "实体关系图",
    "甘特图",
    "Git Graph",
    "思维导图",
    "时间轴",
  ]) {
    const prev = await image.getAttribute("src");
    await page.getByRole("combobox", { name: "图形类型" }).click();
    await page.getByRole("option", { name, exact: true }).click();
    await loaded(prev);
  }
  const prev = await image.getAttribute("src");
  await page.getByText("切换主题", { exact: true }).click();
  await loaded(prev);
  const editor = page.getByLabel("Mermaid 源码");
  await editor.fill("not a diagram");
  await expect(page.getByRole("alert")).toBeVisible();
  await editor.fill("flowchart LR\nA-->B\nclick B https://example.org");
  await expect(page.getByRole("alert")).toContainText("移除配置");
  await page.getByText("还原示例").click();
  await loaded(null);
  const download = page.waitForEvent("download");
  await page.getByText("导出 SVG").click();
  expect((await download).suggestedFilename()).toBe("mermaid.svg");
});
