import { test, expect } from "@playwright/test";
test("主题和布局", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toBeVisible();
  const button = page.locator('button[aria-label^="主题偏好"]').first();
  await button.click();
  await expect(page.locator(".gallery")).toHaveAttribute("data-theme", "abyssus");
  await button.click({ button: "right" });
  await expect(button).toHaveAccessibleName(/主题偏好：跟随系统/);
});

test("画廊全目录与外部渲染", async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  for (const [key, selector] of Object.entries({
    metrics: ".recharts-line",
    line: ".recharts-line",
    bar: ".recharts-bar",
    scatter: ".recharts-scatter-symbol",
    histogram: ".recharts-bar",
    compare: ".recharts-bar",
    matrix: "table",
    roc: ".recharts-line",
    pr: ".recharts-line",
    table: ".recharts-line",
    model: ".run-graph-diagram",
    palette: ".swatches",
    board: ".chart-shell",
    bokeh: "iframe[data-status=ready]",
    plotly: ".js-plotly-plot svg",
    vega: ".run-local-chart svg",
  })) {
    await page.goto("/#" + key);
    await expect(page.locator("main " + selector).first(), key).toBeAttached({ timeout: 16000 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: key })
      .toBeTruthy();
  }
  expect(errors).toEqual([]);
});
test("图例切换与矩阵归一化", async ({ page }) => {
  await page.goto("/#metrics");
  const legend = page.locator(".chart-legend li").first();
  await legend.click();
  await expect(legend).toHaveAttribute("aria-pressed", "false");
  await legend.press("Enter");
  await expect(legend).toHaveAttribute("aria-pressed", "true");
  await page.goto("/#matrix");
  await page.getByLabel("按真实类别归一化").check();
  await expect(page.locator("tbody td").first()).toContainText("%");
});
test("布局恢复、撤销、全屏和设置", async ({ page }) => {
  await page.goto("/#board");
  const cards = page.locator("[data-panel-card]");
  await expect(cards.first()).toHaveAttribute("data-panel-card", "train/loss");
  await page.getByRole("button", { name: "调整面板顺序 train/loss" }).press("ArrowRight");
  await expect(cards.first()).toHaveAttribute("data-panel-card", "val/loss");
  await page.getByText("撤销", { exact: true }).click();
  await expect(cards.first()).toHaveAttribute("data-panel-card", "train/loss");
  await page.getByText("重做", { exact: true }).click();
  await page.reload();
  await expect(cards.first()).toHaveAttribute("data-panel-card", "val/loss");
  await page.getByLabel("全屏查看 val/loss").click();
  await page.getByText("下一面板").click();
  const fullscreen = page.getByRole("dialog", { name: "train/loss" });
  await expect(fullscreen).toBeVisible();
  const fullscreenSettings = fullscreen.getByLabel("面板设置 train/loss");
  await fullscreenSettings.click();
  await expect(page.getByRole("dialog", { name: "面板设置" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(fullscreenSettings).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(fullscreen).toHaveCount(0);
  await page.getByLabel("面板设置 val/loss").click();
  await expect(page.getByRole("dialog", { name: "面板设置" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("搜索面板").fill("/loss/");
  await expect(cards).toHaveCount(2);
});
test("原始数据与图像导出", async ({ page }) => {
  await page.goto("/#board");
  for (const format of ["CSV", "SVG", "PNG"]) {
    await page.getByLabel("更多操作 train/loss").click();
    const button = page.getByRole("button", { name: format, exact: true });
    if (!(await button.isVisible())) await page.locator("[data-state=open].mi-popover .panel-download summary").click();
    const download = page.waitForEvent("download", { timeout: 6000 });
    await button.click();
    expect((await download).suggestedFilename()).toContain(format.toLowerCase());
  }
});

test("从结构图和键盘查看节点及其连接", async ({ page }) => {
  await page.goto("/#model");
  await page.getByRole("button", { name: "查阅 卷积" }).press("Enter");
  await expect(page.locator(".run-graph-detail")).toContainText("上游：音频");
  await expect(page.locator(".run-graph-detail")).toContainText("下游：归一化、分类器");
  await page.getByText("返回全部节点").click();
  await expect(page.locator(".run-graph-diagram")).toBeVisible();
});

test("Vega 坐标轴跟随局部主题", async ({ page }) => {
  await page.goto("/#vega");
  const text = page.locator(".run-local-chart svg text").first();
  await expect(text).toBeVisible();
  const color = () => text.evaluate((el) => getComputedStyle(el).fill);
  const before = await color();
  await page.locator('button[aria-label^="主题偏好"]').first().click();
  await expect.poll(color).not.toBe(before);
});
test("新建分区和表达式面板，保存后重新载入", async ({ page }) => {
  await page.goto("/#board");
  await page.getByRole("button", { name: "新增分区" }).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("分区名称").fill("诊断");
  await modal.getByText("应用", { exact: true }).click();
  await page.getByRole("button", { name: "添加面板" }).last().click();
  await modal.getByLabel("图表标题").fill("损失之差");
  await modal.getByRole("tab", { name: "表达式", exact: true }).click();
  await modal.getByLabel("计算表达式").fill('metric("train/loss") - metric("val/loss")');
  await modal.getByText("应用", { exact: true }).click();
  await expect(modal).toHaveCount(0);
  await page.reload();
  const card = page.locator("[data-panel-card]").filter({ hasText: "损失之差" });
  await expect(card.locator("path.recharts-line-curve").first()).toBeAttached();
});

test("面板设置复用主题对话框，切页时保持高度并保留草稿", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#board");
  const opener = page.getByLabel("面板设置 train/loss");
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "面板设置" });
  await expect(dialog).toBeVisible();
  const title = dialog.getByLabel("图表标题");
  await title.fill("暂存标题");
  const initial = await dialog.boundingBox();
  const footer = await dialog.getByRole("button", { name: "应用", exact: true }).boundingBox();
  for (const tab of ["分组", "显示", "表达式", "数据"]) {
    await dialog.getByRole("tab", { name: tab, exact: true }).click();
    expect(await dialog.boundingBox()).toEqual(initial);
    expect(await dialog.getByRole("button", { name: "应用", exact: true }).boundingBox()).toEqual(footer);
  }
  await expect(title).toHaveValue("暂存标题");
  await dialog.getByRole("tab", { name: "分组", exact: true }).click();
  await dialog.getByRole("combobox", { name: "按运行配置分组" }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("全局设置使用共享横轴选择器，提交后保留所选指标", async ({ page }) => {
  await page.goto("/#board");
  const opener = page.getByRole("button", { name: "全局设置" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "图表设置" });
  await dialog.getByRole("combobox", { name: "当前页面的横轴" }).click();
  await page.getByRole("option", { name: "指标", exact: true }).click();
  await dialog.getByRole("button", { name: "应用", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("请选择横轴指标");
  await dialog.getByRole("combobox", { name: "横轴指标", exact: true }).click();
  await page.getByRole("option", { name: "train/loss", exact: true }).click();
  await dialog.getByRole("button", { name: "应用", exact: true }).click();
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(dialog.getByRole("combobox", { name: "横轴指标", exact: true })).toHaveText("train/loss");
});

test("浏览器标签图标跟随系统，顶栏复用品牌图形", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const icon = page.locator('link[rel="icon"]');
  const mark = page.locator(".wordmark .mark");
  await expect(mark).toBeVisible();
  await expect(mark).toHaveCSS("mask-image", /favicon-light[.]svg/);
  for (const mode of ["light", "dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: mode });
    await expect(icon).toHaveAttribute("href", new RegExp("favicon-" + mode + "[.]svg$"));
    const response = await page.request.get(await icon.evaluate((el: HTMLLinkElement) => el.href));
    expect(response.ok()).toBeTruthy();
    expect((await response.text()).match(/<path /g)).toHaveLength(5);
  }
});

test("画廊滚动条跟随主题，切换示例回到顶部", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/#board");
  const gallery = page.locator(".gallery");
  const thumbColor = () => gallery.evaluate((el) =>
    getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor,
  );
  expect(await gallery.evaluate((el) => getComputedStyle(el, "::-webkit-scrollbar").width)).toBe("6px");
  expect(await gallery.evaluate((el) => getComputedStyle(el, "::-webkit-scrollbar-track").backgroundColor)).toBe(
    "rgba(0, 0, 0, 0)",
  );
  await page.mouse.move(-10, -10);
  await expect.poll(thumbColor).toBe("rgb(199, 205, 200)");
  await page.locator('button[aria-label^="主题偏好"]').first().click();
  await page.mouse.move(-10, -10);
  await expect.poll(thumbColor).toBe("rgb(58, 82, 104)");
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
    await page.evaluate(() => innerHeight),
  );
  await gallery.evaluate((el) => el.scrollTo(0, 300));
  await expect(gallery).toHaveJSProperty("scrollTop", 300);
  await page.goto("/#metrics");
  await expect(gallery).toHaveJSProperty("scrollTop", 0);
});

test("栏目拖动、折叠和键盘重排", async ({ page }) => {
  await page.goto("/#sections");
  const heads = page.locator(".section-grip");
  await expect(heads).toHaveCount(3);
  for (const name of ["训练损失", "分类表现", "样本分布"])
    await page.getByRole("button", { name: new RegExp("^" + name) }).click();
  await heads.first().dragTo(heads.nth(1));
  await expect(heads.first()).toHaveAccessibleName("拖动 分类表现");
  await heads.first().press("ArrowDown");
  await expect(heads.first()).toHaveAccessibleName("拖动 训练损失");
});
test("调整列宽、拖列和排序", async ({ page }) => {
  await page.goto("/#columns");
  const th = page.locator(".mc-columns th");
  const resize = page.getByLabel("调整列宽 损失");
  await resize.press("ArrowRight");
  await expect(resize).toHaveAttribute("aria-valuenow", "161");
  await page.getByRole("button", { name: "损失", exact: true }).click();
  await expect(page.locator(".mc-columns tbody tr").first()).toContainText("增广训练");
  const grip = page.getByLabel("移动列 损失");
  if (page.viewportSize()!.width > 640) await grip.dragTo(page.getByLabel("移动列 准确率 (%)"));
  else await grip.press("ArrowRight");
  await expect(th.nth(2)).toContainText("损失");
  await page.getByRole("button", { name: "重置列" }).click();
  await expect(th.nth(1)).toContainText("损失");
});
