import type { Section } from "../draft";

/** Reports progress from 0 to 1, or null while the amount of work is unknown. */
export type Report = (label: string, fraction: number | null) => void;

export interface Extracted {
  sections: Section[];
  /** Something the user should know about the result. */
  note?: string;
}

export type Extractor = (file: File, report: Report, signal: AbortSignal) => Promise<Extracted>;

/** A failure whose message is written for the user. */
export class ExtractError extends Error {}

// Each library is large, so it only loads when its file type is first used.
const loadExtractor = (fileName: string): Promise<Extractor> => {
  if (/\.pdf$/i.test(fileName)) return import("./pdf").then((m) => m.extractPdf);
  if (/\.pptx$/i.test(fileName)) return import("./pptx").then((m) => m.extractPptx);
  return import("./image").then((m) => m.extractImage);
};

export const extractSections: Extractor = (file, report, signal) => {
  const cancelled = new Promise<never>((_, reject) =>
    signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
  );
  const work = loadExtractor(file.name).then((extract) => extract(file, report, signal));
  // A stopped OCR worker never answers, so don't rely on the work itself to end.
  return Promise.race([work, cancelled]);
};
