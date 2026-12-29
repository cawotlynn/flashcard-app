import { clearSample, DAILY_GOAL, getWeeks, hasSample } from "../activity";
import type { DayActivity } from "../activity";
import { h, plural } from "../dom";

const WEEKS = 12;

/** 0 for no activity, up to 4 for a day that met the daily goal. */
const levelOf = (count: number): number =>
  count === 0 ? 0 : 1 + [0.25, 0.5, 1].filter((share) => count >= share * DAILY_GOAL).length;

const describe = ({ date, count }: DayActivity): string => {
  const day = date.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  return `${count === 0 ? "No cards" : plural(count, "card")} studied on ${day}`;
};

const monthOf = (week: DayActivity[]): string => week[0].date.toLocaleDateString("en", { month: "short" });

/** Labels the first week of each month, unless the next label would touch it. */
const monthLabels = (weeks: DayActivity[][]): HTMLElement[] =>
  weeks.map((week, i) => {
    const starts = i === 0 || monthOf(week) !== monthOf(weeks[i - 1]);
    const crowded = i === 0 && monthOf(week) !== monthOf(weeks[1]);
    return h("span", {}, starts && !crowded && monthOf(week));
  });

export const heatmap = (refresh: () => void): HTMLElement => {
  const weeks = getWeeks(WEEKS);
  const days = weeks.flat();
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const activeDays = days.filter((day) => day.count > 0).length;

  const tip = h("div", { class: "heat-tip", "aria-hidden": "true" });
  const cells = h(
    "ol",
    { class: "heat-cells" },
    ...days.map((day) =>
      day.isFuture
        ? h("li", { class: "future", "aria-hidden": "true" })
        : h(
            "li",
            // Focusable by tap, so the tooltip also works on touch screens.
            { class: `heat-${levelOf(day.count)}${day.isToday ? " today" : ""}`, tabindex: -1 },
            h("span", { class: "sr-only" }, describe(day)),
          ),
    ),
  );
  const chart = h(
    "div",
    { class: "heat-chart" },
    h("div", { class: "heat-months", "aria-hidden": "true" }, ...monthLabels(weeks)),
    h(
      "div",
      { class: "heat-days", "aria-hidden": "true" },
      ...["Mon", "", "Wed", "", "Fri", "", ""].map((label) => h("span", {}, label)),
    ),
    cells,
  );

  const hideTip = (): void => tip.classList.remove("visible");
  const showTip = (e: Event): void => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>("li:not(.future)");
    if (!cell) return hideTip();
    tip.textContent = cell.textContent;
    tip.classList.add("visible");
    // Centered above the cell, but kept inside the panel. CSS does the
    // clamping, so it still holds if the screen is resized or rotated.
    const box = body.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    const width = tip.offsetWidth;
    const center = ((rect.left - box.left + rect.width / 2) / box.width) * 100;
    tip.style.left = `clamp(0px, ${center}% - ${width / 2}px, 100% - ${width}px)`;
    tip.style.top = `${rect.top - box.top - tip.offsetHeight - 6}px`;
  };
  cells.addEventListener("pointerover", showTip);
  cells.addEventListener("pointerleave", hideTip);
  cells.addEventListener("focusin", showTip);
  cells.addEventListener("focusout", hideTip);

  const body = h(
    "div",
    { class: "heat-body" },
    chart,
    h(
      "div",
      { class: "heat-info" },
      h("p", {}, h("strong", {}, String(total)), total === 1 ? " card" : " cards"),
      h("p", {}, h("strong", {}, String(activeDays)), activeDays === 1 ? " active day" : " active days"),
      hasSample() &&
        h(
          "p",
          { class: "heat-sample" },
          "Sample data · ",
          h(
            "button",
            {
              type: "button",
              "aria-label": "Clear sample activity",
              onclick: () => {
                clearSample();
                refresh();
              },
            },
            "Clear",
          ),
        ),
    ),
    tip,
  );

  return h(
    "section",
    { class: "panel" },
    h(
      "div",
      { class: "panel-head" },
      h("h2", {}, "Study activity"),
      h(
        "p",
        { class: "heat-legend" },
        "Less",
        ...[0, 1, 2, 3, 4].map((level) => h("span", { class: `heat-${level}`, "aria-hidden": "true" })),
        "More",
      ),
    ),
    body,
  );
};
