import { DAILY_GOAL, getWeeks, reviewsToday } from "../activity";
import { h, plural, svg } from "../dom";
import { getOverview } from "../store";
import { heatmap } from "./heatmap";

/** Stops a single review from filling the whole chart. */
const MIN_CHART_MAX = 5;

const gradient = (id: string): SVGElement =>
  svg(
    "linearGradient",
    { id },
    svg("stop", { offset: "0%", class: `${id}-from` }),
    svg("stop", { offset: "100%", class: `${id}-to` }),
  );

/** A track with a filled part. `pathLength` makes one dash unit equal 1%. */
const arc = (d: string, gradientId: string, percent: number): SVGElement[] => [
  svg("path", { d, class: "arc-track" }),
  // Round caps would draw a dot at 0%, so leave the fill out.
  ...(percent > 0
    ? [svg("path", { d, class: "arc-fill", stroke: `url(#${gradientId})`, pathLength: 100, "stroke-dasharray": `${percent} 100` })]
    : []),
];

const statPanel = (title: string, chart: HTMLElement, caption: string): HTMLElement =>
  h("section", { class: "panel panel-stat" }, h("h2", {}, title), chart, h("p", { class: "muted" }, caption));

const masteryPanel = (): HTMLElement => {
  const { cards, mastered } = getOverview();
  // Rounds down, so 100% always means every card.
  const percent = cards ? Math.floor((mastered / cards) * 100) : 0;
  return statPanel(
    "Overall mastery",
    h(
      "div",
      { class: "chart" },
      svg(
        "svg",
        { viewBox: "0 0 120 120", class: "donut", "aria-hidden": "true" },
        svg("defs", {}, gradient("grad-mastery")),
        ...arc("M60 8 a52 52 0 1 1 0 104 a52 52 0 1 1 0 -104", "grad-mastery", percent),
      ),
      h("p", { class: "chart-value" }, `${percent}%`),
    ),
    `${mastered} of ${plural(cards, "card")}`,
  );
};

const todayPanel = (): HTMLElement => {
  const count = reviewsToday();
  const left = DAILY_GOAL - count;
  return statPanel(
    "Studied today",
    h(
      "div",
      { class: "chart" },
      h(
        "div",
        { class: "gauge" },
        svg(
          "svg",
          { viewBox: "0 0 160 88", "aria-hidden": "true" },
          svg("defs", {}, gradient("grad-today")),
          ...arc("M10 80 a70 70 0 0 1 140 0", "grad-today", Math.min(100, (count / DAILY_GOAL) * 100)),
        ),
        h("p", { class: "chart-value gauge-value" }, String(count), h("small", {}, ` / ${DAILY_GOAL}`)),
      ),
    ),
    left > 0 ? `${left} to daily goal` : "Daily goal reached",
  );
};

const weekPanel = (): HTMLElement => {
  const [week] = getWeeks(1);
  const max = Math.max(MIN_CHART_MAX, ...week.map((day) => day.count));
  const total = week.reduce((sum, day) => sum + day.count, 0);
  return h(
    "section",
    { class: "panel" },
    h(
      "div",
      { class: "panel-head" },
      h("h2", {}, "7-day activity"),
      h("p", { class: "muted" }, `${plural(total, "review")} this week`),
    ),
    h(
      "ul",
      { class: "chart week" },
      ...week.map(({ date, count, isToday }) => {
        const bar = h("span", { class: "day-bar" });
        bar.style.height = `${(count / max) * 100}%`;
        const name = date.toLocaleDateString("en", { weekday: "long" });
        return h(
          "li",
          // Focusable by tap or click, so the value also shows on touch screens.
          { class: isToday ? "day today" : "day", tabindex: -1 },
          h("span", { class: "day-tip" }, h("span", { class: "sr-only" }, `${name}: `), plural(count, "review")),
          h("span", { class: "day-track" }, count > 0 && bar),
          h("span", { class: "day-label", "aria-hidden": "true" }, name.slice(0, 3)),
        );
      }),
    ),
  );
};

export const dashboard = (refresh: () => void): HTMLElement =>
  h("div", { class: "overview" }, masteryPanel(), todayPanel(), weekPanel(), heatmap(refresh));
