import JSZip from "jszip";
import type { Section } from "../draft";
import { ExtractError } from "./index";
import type { Extractor } from "./index";

const RELATIONSHIPS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const all = (node: Document | Element, name: string): Element[] => [...node.getElementsByTagNameNS("*", name)];

const hasAncestor = (el: Element, name: string): boolean => {
  for (let p = el.parentElement; p; p = p.parentElement) if (p.localName === name) return true;
  return false;
};

/** The text of each paragraph, with manual line breaks as separate lines. */
const paragraphs = (node: Element): string[] =>
  all(node, "p").flatMap((p) =>
    [...all(p, "*")]
      .map((el) => (el.localName === "t" ? el.textContent : el.localName === "br" ? "\n" : ""))
      .join("")
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean),
  );

const readSlide = (slide: Document): Section => {
  let title = "";
  const lines: string[] = [];
  // Shapes hold text boxes and graphic frames hold tables, in document order.
  for (const el of all(slide, "*")) {
    if (hasAncestor(el, "Fallback")) continue; // an older copy of the same shape
    if (el.localName === "sp") {
      const type = all(el, "ph")[0]?.getAttribute("type") ?? "";
      if (["sldNum", "ftr", "dt"].includes(type)) continue;
      const text = paragraphs(el);
      if (type === "title" || type === "ctrTitle") title = text.join(" ");
      else if (text.length > 0) lines.push(...text, "");
    } else if (el.localName === "tr") {
      const cells = all(el, "tc").map((cell) => paragraphs(cell).join(" ")).filter(Boolean);
      // Two columns read as "term: definition".
      if (cells.length > 0) lines.push(cells.join(cells.length === 2 ? ": " : " | "));
    }
  }
  // Slides built from plain text boxes have no marked title.
  if (!title && lines.filter(Boolean).length > 1) title = lines.shift()!;
  return { title, lines };
};

export const extractPptx: Extractor = async (file, report, signal) => {
  report("Opening presentation", null);
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const readXml = async (path: string): Promise<Document> => {
    const entry = zip.file(path);
    if (!entry) throw new Error(`Missing ${path}`);
    return new DOMParser().parseFromString(await entry.async("string"), "application/xml");
  };

  // File names don't follow slide order, so look the order up.
  const presentation = await readXml("ppt/presentation.xml");
  const targets = new Map(
    all(await readXml("ppt/_rels/presentation.xml.rels"), "Relationship").map((rel) => [
      rel.getAttribute("Id"),
      rel.getAttribute("Target") ?? "",
    ]),
  );
  const paths = all(presentation, "sldId").map((slide) => {
    const target = targets.get(slide.getAttributeNS(RELATIONSHIPS, "id")) ?? "";
    return target.startsWith("/") ? target.slice(1) : `ppt/${target}`;
  });

  const sections: Section[] = [];
  for (const [i, path] of paths.entries()) {
    signal.throwIfAborted();
    report(`Reading slide ${i + 1} of ${paths.length}`, i / paths.length);
    const slide = await readXml(path);
    if (slide.documentElement.getAttribute("show") === "0") continue; // hidden slide
    const section = readSlide(slide);
    if (section.title || section.lines.length > 0) sections.push(section);
  }
  if (sections.length === 0) {
    throw new ExtractError(`${file.name} has no text on its slides. Text inside pictures can be imported as PNG or JPG images.`);
  }
  return { sections };
};
