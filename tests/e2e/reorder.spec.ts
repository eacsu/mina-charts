import { expect, test, type Locator, type Page } from "@playwright/test";

async function center(locator: Locator) {
  const rect = (await locator.boundingBox())!;
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

async function openBoard(page: Page) {
  await page.goto("/#board");
  const cards = page.locator("[data-panel-card]");
  await expect(cards.first().locator(".recharts-line-curve").first()).toBeAttached();
  await cards.first().evaluate((card) => {
    document.querySelector(".gallery")!.scrollTop = card.getBoundingClientRect().top - 105;
  });
  return cards;
}

async function hold(page: Page, handle: Locator) {
  const { x, y } = await center(handle);
  await page.mouse.move(x, y);
  await page.mouse.down();
}

async function expectPlainGrip(grip: Locator, color: string) {
  await expect(grip).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(grip).toHaveCSS("color", color);
}

const markers = ".mc-drag-slot, [data-panel-drop], [data-section-drop], [data-panel-append]";

test("拖动面板时实时让位和回退，松手后只保存一次", async ({ page }) => {
  const cards = await openBoard(page);
  const original = await cards.first().boundingBox();
  const grips = page.locator(".panel-grip");
  const from = await center(grips.first());
  const to = await center(grips.nth(1));
  const neighbor = await cards.nth(1).boundingBox();
  const color = await grips.first().evaluate((el) => getComputedStyle(el).color);
  await hold(page, grips.first());
  await expectPlainGrip(grips.first(), color);
  await page.mouse.move(to.x, to.y, { steps: 6 });
  const lifted = page.locator("[data-mc-lifted]");
  await expect(lifted).toHaveAttribute("data-panel-card", "train/loss");
  await expect(lifted).toHaveCSS("position", "fixed");
  await expectPlainGrip(lifted.locator(".panel-grip"), color);
  await expect(lifted).not.toHaveCSS("box-shadow", "none");
  await expect(page.locator(markers)).toHaveCount(0);
  await expect.poll(() => cards.nth(1).boundingBox()).toEqual(original);
  await page.mouse.move(from.x, from.y, { steps: 4 });
  await expect.poll(() => cards.nth(1).boundingBox()).toEqual(neighbor);
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await expect.poll(() => cards.nth(1).boundingBox()).toEqual(original);
  expect(await page.evaluate(() => localStorage.getItem("charts:layout"))).toBeNull();
  const before = (await lifted.boundingBox())!;
  await page.mouse.move(to.x + 40, to.y + 20);
  const after = (await lifted.boundingBox())!;
  expect(after.x - before.x).toBeCloseTo(40, 1);
  expect(after.y - before.y).toBeCloseTo(20, 1);
  await page.mouse.up();
  await expect(cards.first()).toHaveAttribute("data-panel-card", "val/loss");
  await expect(page.locator("[data-mc-lifted]")).toHaveCount(0);
  await expect.poll(() => cards.nth(1).boundingBox()).toEqual(neighbor);
  await page.getByRole("button", { name: "撤销" }).click();
  await expect(page.getByRole("button", { name: "撤销" })).toBeDisabled();
  await expect(cards.first()).toHaveAttribute("data-panel-card", "train/loss");
});

test("面板顶部紧凑，拖动标题不会移动卡片", async ({ page }) => {
  const cards = await openBoard(page);
  await expect(cards.first()).toHaveCSS("padding-top", "4px");
  const title = cards.first().locator(".panel-heading h3");
  await expect(title).not.toHaveCSS("cursor", "grab");
  await hold(page, title);
  const to = await center(cards.nth(1));
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await expect(page.locator("[data-mc-lifted]")).toHaveCount(0);
  await page.mouse.up();
  await expect(cards.first()).toHaveAttribute("data-panel-card", "train/loss");
});

test("从面板手柄起拖，靠近滚动边缘后可跨栏追加面板", async ({ page }) => {
  const cards = await openBoard(page);
  const header = page.locator('[data-section-id="efficiency"] .run-section-heading');
  const grip = cards.first().locator(".panel-grip");
  const { x } = await center(grip);
  const height = page.viewportSize()!.height;
  const color = await cards.first().locator(".panel-grip").evaluate((el) => getComputedStyle(el).color);
  await hold(page, grip);
  await page.mouse.move(x, height - 5, { steps: 5 });
  await expectPlainGrip(page.locator("[data-mc-lifted] .panel-grip"), color);
  await expect.poll(async () => (await center(header)).y).toBeLessThan(height - 100);
  await page.mouse.move(x, height - 150);
  const point = await center(header);
  await page.mouse.move(point.x, point.y);
  await expect(page.locator(markers)).toHaveCount(0);
  await expect.poll(async () => (await center(header)).y).toBeCloseTo(point.y, 1);
  await page.mouse.up();
  await expect(page.locator('[data-section-id="quality"] .run-section-count')).toHaveText("3");
  await expect(page.locator('[data-section-id="efficiency"] .run-section-count')).toHaveText("5");
  const layout = await page.evaluate(() => JSON.parse(localStorage.getItem("charts:layout")!));
  expect(layout.order.efficiency.at(-1)).toBe("train/loss");
});

test("拖动展开的栏目时整栏悬起，Esc 取消，松手排序不触发折叠", async ({ page }) => {
  await page.goto("/#sections");
  const labels = page.locator(".run-section-label");
  await expect(labels.first()).toHaveText("训练损失");
  const from = await center(labels.first());
  const to = await center(labels.nth(1));
  await hold(page, labels.first());
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await expect(page.locator("[data-mc-lifted] .recharts-wrapper")).toBeVisible();
  await expect(page.locator(markers)).toHaveCount(0);
  await expect.poll(async () => (await center(labels.nth(1))).y).toBeCloseTo(from.y, 1);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator("[data-mc-lifted]")).toHaveCount(0);
  await expect.poll(async () => (await center(labels.nth(1))).y).toBeCloseTo(to.y, 1);
  await expect(labels.first()).toHaveText("训练损失");
  await labels.first().dragTo(labels.nth(1));
  await expect(labels.nth(1)).toHaveText("训练损失");
  await expect(page.locator(".run-section-toggle[aria-expanded=true]")).toHaveCount(3);
});

test.describe("触摸屏", () => {
  test.use({ hasTouch: true });

  test("手柄拖动支持触控，系统取消后清理占位", async ({ page }) => {
    const cards = await openBoard(page);
    const session = await page.context().newCDPSession(page);
    const grips = page.locator(".panel-grip");
    const from = await center(grips.first());
    const to = await center(grips.nth(1));
    for (const type of ["touchCancel", "touchEnd"] as const) {
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [to] });
      await expect.poll(() => center(grips.nth(1))).toEqual(from);
      await session.send("Input.dispatchTouchEvent", { type, touchPoints: [] });
      await expect(page.locator("[data-mc-lifted]")).toHaveCount(0);
      await expect.poll(() => center(grips.nth(1))).toEqual(to);
      await expect(cards.first()).toHaveAttribute(
        "data-panel-card",
        type === "touchEnd" ? "val/loss" : "train/loss",
      );
    }
  });
});

test("网格跨行连续让位，单列时上下移动，减少动态效果时直接就位", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openBoard(page);
  const cards = page.locator('[data-section-id="quality"] [data-panel-card]');
  const initial = await cards.evaluateAll((els) => els.map((el) => el.dataset.panelCard));
  const positions = await cards.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  const last = cards.last().locator(".panel-grip");
  const end = await center(last);
  await hold(page, cards.first().locator(".panel-grip"));
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await expect
    .poll(() => cards.evaluateAll((els) => els.slice(1).map((el) => el.getBoundingClientRect().toJSON())))
    .toEqual(positions.slice(0, -1));
  expect(await cards.evaluateAll((els) => els.flatMap((el) => el.getAnimations()).length)).toBe(0);
  await page.mouse.up();
  await expect
    .poll(() => cards.evaluateAll((els) => els.map((el) => el.dataset.panelCard)))
    .toEqual([...initial.slice(1), initial[0]]);
});

test("看板整栏滑动时相邻栏目连同面板一起上移", async ({ page }) => {
  await openBoard(page);
  const sections = page.locator("[data-section-id]");
  await page.locator(".gallery").evaluate((el) => (el.scrollTop = 180));
  const first = await center(sections.first().locator(".section-grip"));
  const next = await center(sections.nth(1).locator(".section-grip"));
  const grip = sections.first().locator(".section-grip");
  const color = await grip.evaluate((el) => getComputedStyle(el).color);
  await hold(page, grip);
  await expectPlainGrip(grip, color);
  await page.mouse.move(first.x, (first.y + next.y) / 2 + 20, { steps: 5 });
  await expectPlainGrip(page.locator("[data-mc-lifted] .section-grip"), color);
  await expect
    .poll(async () => (await center(sections.nth(1).locator(".section-grip"))).y)
    .toBeCloseTo(first.y, 1);
  await page.mouse.up();
  await expect(sections.first()).toHaveAttribute("data-section-id", "efficiency");
  await expect(sections.first().locator("[data-panel-card]").first()).toHaveAttribute(
    "data-panel-card",
    "system/memory",
  );
});
