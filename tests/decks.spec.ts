import { createDeck, expect, expectNoSidewaysScroll, openLibrary, PHONE, test } from "./helpers";

test("creates a deck, then adds, edits and deletes cards", async ({ page }) => {
  await openLibrary(page);
  await page.locator(".new-deck-tile").click();
  await page.getByRole("button", { name: "Create deck" }).click();
  await expect(page.getByText("Name is required.")).toBeVisible();
  await page.keyboard.press("Escape");

  // The name also checks that user text is never treated as HTML.
  await createDeck(page, "<img src=x onerror=alert(1)>");
  await page.getByRole("button", { name: "Add card manually" }).click();
  for (const n of [1, 2]) {
    await page.getByLabel("Question").fill(`Q${n}`);
    await page.getByLabel("Answer").fill(`A${n}`);
    await page.getByRole("dialog").getByRole("button", { name: "Add card" }).click();
  }
  await page.getByRole("button", { name: "Done" }).click();
  const rows = page.locator(".card-row");
  await expect(rows).toHaveCount(2);

  await page.getByRole("button", { name: "Edit card: Q2" }).click();
  await page.getByLabel("Answer").fill("Changed");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(rows.first()).toContainText("Changed");

  await page.getByRole("button", { name: "Delete card: Q2" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await page.reload();
  await expect(rows).toHaveCount(1);
});

test("stays empty after every deck is deleted", async ({ page }) => {
  await openLibrary(page);
  for (const left of [2, 1, 0]) {
    await page.locator(".deck-card .icon-button").first().click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.locator(".deck-card")).toHaveCount(left);
  }
  await page.reload();
  await expect(page.getByText("No decks yet.")).toBeVisible();
});

test("moves cards over from the old single-deck app", async ({ page }) => {
  await openLibrary(page, {
    "flashcard-quiz-app:cards": JSON.stringify([{ id: "a", questionText: "old q", questionAnswer: "old a" }, { junk: 1 }]),
  });
  await expect(page.locator(".deck-card")).toHaveCount(4);
  await expect(page.locator(".deck-card").first()).toContainText("My Flashcards");
  await page.reload();
  await expect(page.locator(".deck-card")).toHaveCount(4);
});

test("backs up unreadable data instead of losing it", async ({ page }) => {
  await openLibrary(page, { "flashcard-quiz-app:decks": "{bad" });
  await expect(page.locator(".deck-card")).toHaveCount(3);
  expect(await page.evaluate(() => localStorage.getItem("flashcard-quiz-app:decks:backup"))).toBe("{bad");
});

test("remembers the chosen theme", async ({ page }) => {
  await openLibrary(page);
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("studies a deck with the keyboard and mouse", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openLibrary(page);
  await page.getByRole("link", { name: "Practice Web Fundamentals" }).click();
  const counter = page.locator(".counter");
  const card = page.locator(".flashcard");
  await expect(counter).toHaveText("1 / 6");
  await expectNoSidewaysScroll(page);

  await page.keyboard.press("1"); // rating does nothing before the flip
  await expect(counter).toHaveText("1 / 6");
  await page.keyboard.press("ArrowLeft");
  await expect(counter).toHaveText("6 / 6");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(card).toHaveClass(/flipped/);

  await page.getByRole("button", { name: /^Good/ }).click();
  await expect(counter).toHaveText("2 / 6");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");

  // Changing a rating replaces it: 7 days × 3, not (7 × 2) × 3.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  await page.keyboard.press("4");
  const interval = await page.evaluate(
    () => JSON.parse(localStorage.getItem("flashcard-quiz-app:decks")!).decks[0].cards[0].intervalDays,
  );
  expect(interval).toBe(21);

  // Space must flip the card after a mouse click, not press Shuffle again.
  await page.getByRole("button", { name: "Shuffle" }).click();
  for (const key of ["1", "1", "3", "3", "3"]) {
    await page.keyboard.press("Space");
    await expect(card).toHaveClass(/flipped/);
    await page.keyboard.press(key);
  }
  await expect(page.getByRole("heading", { name: "Nice work!" })).toBeVisible();
  await expect(page.locator(".summary-counts dd")).toHaveText(["2", "0", "3", "1"]);
  await page.getByRole("button", { name: "Review 2 missed cards" }).click();
  await expect(counter).toHaveText("1 / 2");

  await page.goto("/");
  await expect(page.locator(".gauge-value")).toHaveText("6 / 20");
});
