import { countByStatus } from "./store";
import type { Card, CardStatus } from "./types";

type Child = Node | string | null | false;
type Props = Record<string, string | number | boolean | ((e: Event) => void)>;

/**
 * Builds an element. `onclick`-style function props become listeners and
 * everything else becomes an attribute. String children become text nodes, so
 * user input is never parsed as HTML.
 */
export const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === "function") el.addEventListener(key.slice(2), value);
    else if (typeof value === "boolean") el.toggleAttribute(key, value);
    else el.setAttribute(key, String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false));
  return el;
};

/** Like `h`, for SVG elements. */
export const svg = (
  tag: string,
  attrs: Record<string, string | number> = {},
  ...children: SVGElement[]
): SVGElement => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  el.append(...children);
  return el;
};

const ICONS = {
  plus: "M12 5v14M5 12h14",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  sun: "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
};

export const icon = (name: keyof typeof ICONS): SVGElement =>
  svg("svg", { viewBox: "0 0 24 24", class: "icon", "aria-hidden": "true" }, svg("path", { d: ICONS[name] }));

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

export const STATUS_LABELS: Record<CardStatus, string> = {
  new: "New",
  learning: "Learning",
  mastered: "Mastered",
};

export const statusPills = (cards: Card[]): HTMLElement => {
  const counts = countByStatus(cards);
  return h(
    "div",
    { class: "pills" },
    ...(Object.keys(STATUS_LABELS) as CardStatus[]).map((status) =>
      h("span", { class: `pill pill-${status}` }, `${counts[status]} ${STATUS_LABELS[status]}`),
    ),
  );
};
