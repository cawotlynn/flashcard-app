import { h, icon } from "./dom";

// index.html reads the same key before first paint, to avoid a flash.
const THEME_KEY = "flashcard-quiz-app:theme";

const isLight = (): boolean => document.documentElement.dataset.theme === "light";

export const themeToggle = (): HTMLButtonElement => {
  const button = h("button", {
    type: "button",
    class: "btn btn-icon",
    onclick: () => {
      const theme = isLight() ? "dark" : "light";
      document.documentElement.dataset.theme = theme;
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // The choice just won't be remembered.
      }
      update();
    },
  });
  const update = (): void => {
    const label = `Switch to ${isLight() ? "dark" : "light"} theme`;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.replaceChildren(icon(isLight() ? "moon" : "sun"));
  };
  update();
  return button;
};
