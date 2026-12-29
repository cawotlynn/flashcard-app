import { expect, expectNoSidewaysScroll, openLibrary, PHONE, test } from "./helpers";

// A Thursday, so the week has both past and future days.
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date("2026-12-31T12:00:00")));

test("shows mastery, today and this week", async ({ page }) => {
  await openLibrary(page);
  await expect(page.locator(".donut + .chart-value")).toHaveText("35%");
  await expect(page.locator(".gauge-value")).toHaveText("0 / 20");
  const days = page.locator(".day-tip");
  await expect(days.nth(1)).toHaveText("Tuesday: 6 reviews");
  await expect(days.nth(2)).toHaveText("Wednesday: 5 reviews");
  await expect(page.locator(".day.today")).toContainText("Thursday: 0 reviews");
});

test("heatmap covers 12 weeks and its sample can be cleared", async ({ page }) => {
  await openLibrary(page);
  const cells = page.locator(".heat-cells li:not(.future)");
  await expect(cells).toHaveCount(81);
  await expect(cells.first()).toContainText("Mon, Oct 12, 2026");

  await cells.nth(79).hover();
  await expect(page.locator(".heat-tip")).toHaveText("5 cards studied on Wed, Dec 30, 2026");
  await page.getByRole("heading", { level: 1 }).hover();
  await expect(page.locator(".heat-tip")).toBeHidden();

  const before = await cells.allTextContents();
  await page.reload();
  await expect(cells).toHaveText(before);

  await page.getByRole("button", { name: "Clear sample activity" }).click();
  await expect(cells.filter({ hasNotText: "No cards" })).toHaveCount(2);
  await page.reload();
  await expect(cells.filter({ hasNotText: "No cards" })).toHaveCount(2);
});

test("sample activity never changes real history", async ({ page }) => {
  const real = JSON.stringify({ "2026-12-01": 33, "2026-12-20": 2 });
  await openLibrary(page, { "flashcard-quiz-app:activity": real });
  const cells = page.locator(".heat-cells li");
  await expect(cells.filter({ hasText: "Dec 1, 2026" })).toHaveText(/^33 cards/);
  await expect(cells.filter({ hasText: "Dec 10, 2026" })).toHaveText(/^No cards/);
  expect(await page.evaluate(() => localStorage.getItem("flashcard-quiz-app:activity"))).toBe(real);
});

for (const width of [320, 375, 479, 480, 500, 640, 700, 800, 1366]) {
  test(`layout fits at ${width}px`, async ({ page }) => {
    const height = width < 480 ? PHONE.height : 700;
    await page.setViewportSize({ width, height });
    await openLibrary(page);
    await expectNoSidewaysScroll(page);

    const layout = await page.evaluate(() => {
      const box = (el: Element) => el.getBoundingClientRect();
      const panels = [...document.querySelectorAll(".panel")];
      const overflowing = panels.flatMap((panel) =>
        [...panel.querySelectorAll("*")]
          .filter((el) => !el.closest(".day-tip, .heat-tip, .sr-only, .heat-months, defs"))
          .filter((el) => box(el).left < box(panel).left || box(el).right > box(panel).right || box(el).bottom > box(panel).bottom)
          .map((el) => el.getAttribute("class") ?? el.tagName),
      );
      const cell = box(document.querySelector(".heat-cells li")!);
      return {
        overflowing,
        columns: new Set(panels.map((panel) => Math.round(box(panel).left))).size,
        labelOffset: Math.abs(box(document.querySelector(".heat-days span")!).top - cell.top),
        deckTop: box(document.querySelector(".deck-card")!).top,
      };
    });
    expect(layout.overflowing).toEqual([]);
    expect(layout.columns).toBe(width < 480 ? 1 : 2);
    expect(layout.labelOffset).toBeLessThan(1);
    // The first deck should be visible without scrolling.
    if (width >= 375) expect(layout.deckTop).toBeLessThan(height - 60);
  });
}
