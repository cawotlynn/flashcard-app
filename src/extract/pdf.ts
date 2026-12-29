import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { Section } from "../draft";
import { ExtractError } from "./index";
import type { Extractor } from "./index";

GlobalWorkerOptions.workerSrc = workerUrl;

interface Line {
  text: string;
  /** Font size, used to tell headings from body text. */
  size: number;
  y: number;
}

type TextItem = { str: string; height: number; transform: number[]; hasEOL: boolean };

/** "7", "Page 7", "7 / 20" or "Page 7 of 20" */
const PAGE_NUMBER = /^(?:page\s+)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i;

const toLines = (items: TextItem[]): Line[] => {
  const lines: Line[] = [];
  let line: Line = { text: "", size: 0, y: 0 };
  const finish = (): void => {
    const text = line.text.replace(/\s+/g, " ").trim();
    if (text && !PAGE_NUMBER.test(text)) lines.push({ ...line, text });
    line = { text: "", size: 0, y: 0 };
  };
  for (const { str, height, transform, hasEOL } of items) {
    if (str.trim()) {
      line.size = Math.max(line.size, height);
      line.y = transform[5];
    }
    line.text += str;
    if (hasEOL) finish();
  }
  finish();
  return lines;
};

/** The font size used by the most characters. */
const bodySize = (lines: Line[]): number => {
  const counts = new Map<number, number>();
  for (const { size, text } of lines) {
    const key = Math.round(size * 2) / 2;
    counts.set(key, (counts.get(key) ?? 0) + text.length);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
};

/** Removes headers and footers: lines repeated on more than half of the pages. */
const withoutRepeats = (pages: Line[][]): Line[][] => {
  if (pages.length < 3) return pages;
  const counts = new Map<string, number>();
  for (const page of pages) {
    for (const k of new Set(page.map((line) => line.text))) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return pages.map((page) => page.filter((line) => counts.get(line.text)! <= pages.length / 2));
};

/** Starts a new section at every line that is clearly larger than the body text. */
const toSections = (pages: Line[][]): Section[] => {
  const body = bodySize(pages.flat());
  const sections: Section[] = [{ title: "", lines: [] }];
  for (const page of pages) {
    let previous: Line | null = null;
    for (const line of page) {
      const current = sections[sections.length - 1];
      const isHeading = line.size >= body * 1.15 && line.text.length <= 120;
      if (isHeading) {
        const wrapped = previous?.size === line.size && current.title && current.lines.length === 0;
        if (wrapped) current.title += ` ${line.text}`;
        else sections.push({ title: line.text, lines: [] });
      } else {
        const gap = previous && previous.y - line.y > line.size * 2;
        if (gap && current.lines.length > 0) current.lines.push("");
        current.lines.push(line.text);
      }
      previous = line;
    }
  }
  return sections.filter((section) => section.title || section.lines.length > 0);
};

export const extractPdf: Extractor = async (file, report, signal) => {
  report("Opening PDF", null);
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 });
  try {
    const pdf = await task.promise;
    const pages: Line[][] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted();
      report(`Reading page ${i} of ${pdf.numPages}`, (i - 1) / pdf.numPages);
      const page = await pdf.getPage(i);
      const { items } = await page.getTextContent();
      pages.push(toLines(items.filter((item): item is typeof item & TextItem => "str" in item)));
      page.cleanup();
    }
    const sections = toSections(withoutRepeats(pages));
    if (sections.length === 0) {
      throw new ExtractError(
        `${file.name} has no selectable text, so it may be a scan. Save its pages as PNG or JPG images and import those.`,
      );
    }
    return { sections };
  } catch (err) {
    if ((err as Error).name === "PasswordException") {
      throw new ExtractError(`${file.name} is password protected. Save an unlocked copy and import that.`);
    }
    throw err;
  } finally {
    void task.destroy();
  }
};
