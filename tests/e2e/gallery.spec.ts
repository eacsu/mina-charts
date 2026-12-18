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
  await expect(legend).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await legend.click();
  await expect(legend).toHaveAttribute("aria-pressed", "false");
  await legend.press("Enter");
  await expect(legend).toHaveAttribute("aria-pressed", "true");
  await expect(legend).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.goto("/#matrix");
  await page.getByRole("radio", { name: "百分比" }).check();
  await expect(page.locator("tbody td").first()).toContainText("%");
});
test("面板标题和操作同排，拖拽手柄悬停时不高亮", async ({ page }) => {
  await page.goto("/#board");
  const header = page.locator(".panel-heading").first();
  const grip = header.locator(".panel-grip");
  const color = await grip.evaluate((el) => getComputedStyle(el).color);
  await grip.hover();
  await expect(grip).toHaveCSS("color", color);
  await expect(grip).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const centers = await header.locator(".panel-grip, h3, .panel-heading-actions").evaluateAll((items) =>
    items.map((item) => {
      const { y, height } = item.getBoundingClientRect();
      return y + height / 2;
    }),
  );
  expect(centers).toHaveLength(3);
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1);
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
test("折叠栏目后仍可置顶、设置和在相邻位置新增分区", async ({ page }) => {
  await page.goto("/#board");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.locator(".run-section-toggle").last().click();
  const pin = button("置顶 资源与性能");
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".run-section-label").first()).toHaveText("资源与性能");
  await expect(page.locator(".run-section-toggle").first()).toHaveAttribute("aria-expanded", "false");
  await button("分区设置 资源与性能").click();
  await expect(page.getByLabel("分区名称")).toHaveValue("资源与性能");
  await page.keyboard.press("Escape");
  await button("分区操作 资源与性能").click();
  await button("在下方新增分区").click();
  await page.getByLabel("分区名称").fill("新增栏目");
  await button("应用").click();
  await expect(page.locator(".run-section-label")).toHaveText(["资源与性能", "新增栏目", "训练与验证"]);
});

test("新建分区和表达式面板，保存后重新载入", async ({ page }) => {
  await page.goto("/#board");
  await page.getByRole("button", { name: "新增分区" }).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("分区名称").fill("诊断");
  await modal.getByText("应用", { exact: true }).click();
  await page.getByRole("button", { name: "分区操作 诊断" }).click();
  await page.getByRole("button", { name: "添加面板" }).click();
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

test("栏目标题悬停时无底色，仍可点击和键盘折叠", async ({ page }) => {
  await page.goto("/#board");
  const toggle = page.locator(".run-section-toggle").first();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.hover();
  await expect(toggle).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
});

test("栏目拖动、折叠和键盘重排", async ({ page }) => {
  await page.goto("/#sections");
  const heads = page.locator(".section-grip");
  await expect(heads).toHaveCount(3);
  for (const section of await page.locator("[data-section-id]").all()) {
    await expect(section).toHaveCSS("border-top-width", "1px");
  }
  for (const name of ["训练损失", "分类表现", "样本分布"])
    await page.getByRole("button", { name: new RegExp("^" + name) }).click();
  const sections = page.locator("[data-section-id]");
  const first = (await sections.first().boundingBox())!;
  const next = (await sections.nth(1).boundingBox())!;
  const heading = (await sections.first().locator(".run-section-heading").boundingBox())!;
  expect(heading.y - first.y - 1).toBeCloseTo(next.y - heading.y - heading.height, 1);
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

test("分组导航覆盖全部示例，支持键盘与移动端返回", async ({ page }, info) => {
  await page.goto("/#metrics");
  const mobile = info.project.name === "mobile";
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  if (mobile) await button("打开导航").click();
  const nav = page.getByRole("navigation", { name: "主导航" });
  const links: string[] = [];
  for (const label of ["基础图表", "机器学习", "关系图", "版本管理", "时间与调度", "外部格式", "表格与看板"]) {
    if (mobile) await button(label).click();
    else await button(label).press("ArrowDown");
    const items = nav.getByRole("link");
    await expect(items.first()).toBeVisible();
    if (label === "机器学习") {
      await expect(nav.getByRole("link", { name: "训练曲线" })).toHaveAttribute("aria-current", "page");
    }
    if (label === "机器学习" || label === "时间与调度") {
      const [group, pair] = label === "机器学习"
        ? ["模型查阅", ["#model", "#large-model"]] as const
        : ["资源调度", ["#resources", "#gpu"]] as const;
      const section = nav.locator(".mi-nav-group").filter({ has: page.getByText(group, { exact: true }) });
      await expect(section.getByRole("link")).toHaveCount(2);
      for (const href of pair) await expect(section.locator(`a[href="${href}"]`)).toBeVisible();
    }
    links.push(...(await items.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")!))));
    if (label !== "表格与看板") await page.keyboard.press("Escape");
  }
  expect(links).toEqual(expect.arrayContaining(["donut", "pie", "column", "bar", "stacked"].map(k => "#distribution-" + k)));
  await nav.getByRole("link", { name: "实验比较看板" }).click();
  await expect(page).toHaveURL(/#board$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("实验比较看板");
  await button("查找组件").click();
  const catalog = await page.locator(".catalog-results a").evaluateAll(nodes => nodes.map(a => a.getAttribute("href")!));
  await page.keyboard.press("Escape");
  expect([...links].sort()).toEqual(catalog.sort());
  expect(new Set(links).size).toBe(catalog.length);

});

test("展厅搜索匹配分类、名称、组件名和链接标识", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "查找组件" }).click();
  const dialog = page.getByRole("dialog", { name: "查找组件" });
  const input = dialog.getByLabel("查找组件", { exact: true }).first();
  for (const query of ["分类评估", "混淆矩阵", "ConfusionMatrix", "matrix"]) {
    await input.fill(query);
    await expect(dialog.getByRole("link", { name: /混淆矩阵/ })).toBeVisible();
  }
  await input.fill("不存在的组件");
  await expect(dialog.getByRole("status")).toHaveText("没有匹配的组件");
  await input.fill("ModelGraph");
  await input.press("Enter");
  await expect(page).toHaveURL(/#model$/);
  await expect(dialog).toBeHidden();
});

test("混淆矩阵在不同规模和主题下保持方格", async ({ page }) => {
  await page.goto("/#matrix");
  const table = page.getByRole("table", { name: "混淆矩阵" });
  const cells = table.locator("tbody td");
  const first = cells.first();
  await expect(first).toHaveText("90");
  await page.getByRole("radio", { name: "百分比" }).check();
  await expect(first).toHaveText("90.9%");
  await page.getByRole("radio", { name: "计数" }).check();
  await expect(first).toHaveText("90");
  const ink = () => first.evaluate(el => getComputedStyle(el).color);
  const lightInk = await ink();
  await page.locator('button[aria-label^="主题偏好"]').first().click();
  await expect.poll(ink).not.toBe(lightInk);
  for (const size of [3, 5, 10, 20]) {
    if (size !== 3) {
      await page.getByRole("combobox", { name: "矩阵规模" }).click();
      await page.getByRole("option", { name: size + " × " + size, exact: true }).click();
      await expect(table.locator('th[scope="col"] button').nth(4)).toHaveText("室内多人交谈与背景音乐");
    }
    await expect(cells).toHaveCount(size * size);
    expect(await cells.evaluateAll(items => items.every(item => {
      const { width, height } = item.getBoundingClientRect();
      return Math.abs(width - height) < 1 && height >= 48 && height <= 120;
    }))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await cells.last().scrollIntoViewIfNeeded();
  await expect(cells.last()).toBeInViewport();
});

test("混淆矩阵按行显示召回率，按列显示精确率", async ({ page }) => {
  await page.goto("/#matrix");
  const table = page.getByRole("table", { name: "混淆矩阵" });
  const row = table.locator('th[scope="row"] button').first();
  const col = table.locator('th[scope="col"] button').first();
  const tip = page.getByRole("tooltip");
  await expect(table.locator("tbody td").first()).toHaveCSS("box-shadow", "none");
  await row.hover();
  await expect(tip).toHaveText("语音 · 召回率 90.9%（90 / 99）");
  await col.hover();
  await expect(tip).toHaveText("语音 · 精确率 87.4%（90 / 103）");
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
  await page.getByRole("radio", { name: "百分比" }).check();
  await col.focus();
  await expect(tip).toHaveText("语音 · 精确率 87.4%（90 / 103）");
  await table.locator("tbody td").nth(1).hover();
  await expect(tip).toHaveText("语音 → 音乐 · 4 条");
  await table.locator("tbody td").nth(3).hover();
  await expect(tip).toHaveText("音乐 → 语音 · 8 条");
  await table.locator("tbody td").first().hover();
  await expect(tip).toHaveText("语音 → 语音 · 90 条");
});

test("快速划过导航不会误展开或切换栏目", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "仅桌面导航使用鼠标悬停");
  await page.clock.install();
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "主导航" });
  const first = nav.getByRole("button", { name: "基础图表" });
  const second = nav.getByRole("button", { name: "机器学习" });
  await expect(first).toBeVisible();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 2000));
  await first.hover();
  await page.clock.runFor(150);
  await expect(first).toHaveAttribute("aria-expanded", "false");
  await second.hover();
  await page.clock.runFor(300);
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await first.hover();
  await page.clock.runFor(150);
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await page.clock.runFor(150);
  await expect(first).toHaveAttribute("aria-expanded", "true");
});
