import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { fileURLToPath } from "node:url";

export { expect };

export const PHONE = { width: 375, height: 760 };

/** Every test also fails on an uncaught error or a request to another server. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (err) => problems.push(`Uncaught: ${err.message}`));
    page.on("request", (request) => {
      const { protocol, hostname } = new URL(request.url());
      if (/^(https?|wss?):$/.test(protocol) && hostname !== "localhost") {
        problems.push(`External request: ${request.url()}`);
      }
    });
    await use(page);
    expect(problems).toEqual([]);
  },
});

export const fixture = (name: string): string =>
  fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

/** Opens the library, optionally with values already in localStorage. */
export const openLibrary = async (page: Page, storage: Record<string, string> = {}): Promise<void> => {
  if (Object.keys(storage).length > 0) {
    await page.goto("/favicon.svg"); // same origin, without starting the app
    await page.evaluate((entries) => {
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    }, storage);
  }
  await page.goto("/");
  await expect(page.locator(".overview")).toBeVisible();
};

export const createDeck = async (page: Page, name: string): Promise<void> => {
  await page.locator(".new-deck-tile").click();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create deck" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};

/** Simulates dragging files from the desktop onto an element. */
export const dragFiles = (
  page: Page,
  selector: string,
  type: "dragover" | "drop",
  files: Record<string, string>,
): Promise<void> =>
  page.evaluate(
    ({ selector, type, files }) => {
      const dataTransfer = new DataTransfer();
      for (const [name, text] of Object.entries(files)) dataTransfer.items.add(new File([text], name));
      document
        .querySelector(selector)!
        .dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
    },
    { selector, type, files },
  );

export const expectNoSidewaysScroll = async (page: Page): Promise<void> => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
};
