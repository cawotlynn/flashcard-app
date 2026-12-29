import type { Page } from "@playwright/test";
import { createDeck, dragFiles, expect, expectNoSidewaysScroll, fixture, openLibrary, PHONE, test } from "./helpers";

const importFile = async (page: Page, name: string): Promise<void> => {
  await page.getByRole("banner").getByRole("button", { name: "Import" }).click();
  await page.locator("dialog .file-input").setInputFiles(fixture(name));
};

/** The [question, answer] pairs in the editable preview. */
const previewed = async (page: Page): Promise<string[][]> => {
  await expect(page.locator(".import-preview li").first()).toBeVisible({ timeout: 20_000 });
  return page
    .locator(".import-preview li")
    .evaluateAll((items) => items.map((item) => [...item.querySelectorAll("textarea")].map((input) => input.value)));
};

const error = (page: Page) => page.locator("dialog .form-message.error");

test("imports a dropped CSV as a new deck", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openLibrary(page);
  await dragFiles(page, "main", "dragover", { "Biology.csv": "" });
  await expect(page.locator("body")).toHaveClass(/drag-over/);
  await dragFiles(page, "main", "drop", { "Biology.csv": "Question,Answer\nQ1,<b>A1</b>\nQ2,A2\nbad\nQ2,A2" });

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Found 2 cards");
  await expect(dialog).toContainText("Skipped 1 row");
  await expect(dialog).toContainText("Skipped 1 duplicate");
  await expect(page.getByLabel("Deck name")).toHaveValue("Biology");
  await page.getByRole("button", { name: "Import 2 cards" }).click();
  await expect(page.locator(".card-row")).toHaveCount(2);
  await expect(page.locator(".card-row").first()).toContainText("<b>A1</b>");
  await expectNoSidewaysScroll(page);
});

test("ignores files dropped while studying", async ({ page }) => {
  await openLibrary(page);
  await page.getByRole("link", { name: /^Practice/ }).first().click();
  await expect(page.locator(".flashcard")).toBeVisible();
  await dragFiles(page, "main", "drop", { "x.csv": "a,b" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".flashcard")).toBeVisible();
});

test("adds to an existing deck and explains problems", async ({ page }) => {
  await openLibrary(page);
  await page.getByRole("link", { name: "Web Fundamentals", exact: true }).click();
  await page.getByRole("button", { name: "Import" }).click();
  await dragFiles(page, "dialog", "drop", { "x.docx": "a" });
  await expect(error(page)).toContainText("can't be imported");
  await dragFiles(page, "dialog", "drop", { "a.txt": "a - b", "b.txt": "c - d" });
  await expect(error(page)).toContainText("one file at a time");
  await dragFiles(page, "dialog", "drop", { "a.txt": "a - b\nc - d" });
  await page.getByRole("button", { name: "Import 2 cards" }).click();
  await expect(page.locator(".card-row")).toHaveCount(8);

  await page.getByRole("button", { name: "Import" }).click();
  await dragFiles(page, "dialog", "drop", { "a.txt": "a - b\nc - d" });
  await expect(error(page)).toContainText("already in this deck");

  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await dragFiles(page, "dialog", "drop", { "n.txt": "n - m" });
  await page.getByRole("button", { name: "Import 1 card" }).click();
  await expect(error(page)).toContainText("Nothing was imported");
});

test("an empty deck offers one add button and a drop box", async ({ page }) => {
  await openLibrary(page);
  await createDeck(page, "Empty");
  await expect(page.locator(".section-head button")).toHaveCount(0);

  const chooser = page.waitForEvent("filechooser");
  await page.locator(".empty-deck .dropzone").click();
  await (await chooser).setFiles({ name: "x.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\nc,d") });
  await page.getByRole("button", { name: "Import 2 cards" }).click();
  await expect(page.locator(".card-row")).toHaveCount(2);
  await expect(page.locator(".section-head button")).toHaveCount(2);
  await expect(page.locator(".empty-deck")).toHaveCount(0);
});

test("reads a PDF", async ({ page }) => {
  await openLibrary(page);
  await importFile(page, "notes.pdf");
  const cards = await previewed(page);
  expect(cards.map(([front]) => front)).toEqual(["Cell Biology", "Osmosis", "Diffusion", "Stages of mitosis"]);
  expect(cards[3][1]).toBe("Prophase\nMetaphase\nAnaphase");
});

test("reads a PPTX in slide order, then edits and removes drafts", async ({ page }) => {
  await openLibrary(page);
  await importFile(page, "deck.pptx");
  expect(await previewed(page)).toEqual([
    ["The Water Cycle", "Evaporation\nCondensation\nRain & snow"],
    ["Mantle", "Layer below the crust"],
    ["Magma", "Molten rock underground"],
    ["Untitled heading", "First point"],
  ]);

  await page.getByRole("button", { name: "Remove card" }).nth(1).click();
  const question = page.getByLabel("Question").first();
  await question.fill("");
  await page.getByRole("button", { name: "Import 3 cards" }).click();
  await expect(error(page)).toContainText("needs a question and an answer");
  await question.fill("Water cycle steps?");
  await page.getByRole("button", { name: "Import 3 cards" }).click();
  await expect(page.locator(".card-front")).toHaveText(["Water cycle steps?", "Magma", "Untitled heading"]);
});

test("reads text from PNG and JPG images", async ({ page }) => {
  await openLibrary(page);
  await importFile(page, "qa.png");
  expect(await previewed(page)).toEqual([
    ["What is the capital of France?", "Paris"],
    ["What gas do plants absorb?", "Carbon dioxide"],
  ]);
  await page.getByRole("button", { name: "Change file" }).click();
  await page.locator("dialog .file-input").setInputFiles(fixture("terms.jpg"));
  expect((await previewed(page)).map(([front]) => front)).toEqual(["Osmosis", "Diffusion", "Enzyme"]);
});

for (const [file, message] of [
  ["blank.pdf", "no selectable text"],
  ["blank.jpeg", "No readable text"],
  ["bad.pdf", "couldn't be read"],
  ["bad.pptx", "couldn't be read"],
  ["bad.png", "couldn't be read"],
]) {
  test(`explains why ${file} can't be imported`, async ({ page }) => {
    await openLibrary(page);
    await importFile(page, file);
    await expect(error(page)).toContainText(message, { timeout: 20_000 });
  });
}

test("a long PDF can be cancelled, and drops page footers", async ({ page }) => {
  await openLibrary(page);
  await importFile(page, "long.pdf");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("dialog .dropzone")).toBeVisible();

  await page.locator("dialog .file-input").setInputFiles(fixture("long.pdf"));
  const cards = await previewed(page);
  expect(cards).toHaveLength(25);
  expect(cards[1]).toEqual(["Topic 2", "Detail about item 2"]);
  await expect(page.getByRole("button", { name: "Import 150 cards" })).toBeVisible();
});

test("shows big imports in batches but imports every card", async ({ page }) => {
  await openLibrary(page);
  await importFile(page, "many.csv");
  expect(await previewed(page)).toHaveLength(25);
  await page.getByRole("button", { name: "Show 25 more of 35" }).click();
  await expect(page.locator(".import-preview li")).toHaveCount(50);
  await page.getByRole("button", { name: "Import 60 cards" }).click();
  await expect(page.locator(".card-row")).toHaveCount(60);
});

test("turns plain notes in a TXT file into drafts", async ({ page }) => {
  await openLibrary(page);
  await importFile(page, "prose.txt");
  expect((await previewed(page))[0][0]).toBe("What is Gravity?");
});
