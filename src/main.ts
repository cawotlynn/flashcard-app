import { getDeck } from "./store";
import type { View } from "./types";
import { deckView } from "./views/deck";
import { libraryView } from "./views/library";
import { studyView } from "./views/study";

const app = document.getElementById("app") as HTMLDivElement;
let current: View;

/** Routes: #/ (library), #/deck/:id and #/study/:id. */
const resolveView = (): View => {
  const [, page, id] = location.hash.split("/");
  const deck = id ? getDeck(id) : undefined;
  if (deck && page === "deck") return deckView(deck, render);
  if (deck && page === "study" && deck.cards.length > 0) return studyView(deck);
  return libraryView(render);
};

const render = (): void => {
  current = resolveView();
  app.replaceChildren(current.el);
  document.title = current.title;
};

window.addEventListener("hashchange", () => {
  document.querySelectorAll("dialog").forEach((dialog) => dialog.close());
  render();
  window.scrollTo(0, 0);
});

document.addEventListener("keydown", (e) => {
  // Leave browser shortcuts such as Alt+← (back) alone.
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  current.onKey?.(e);
});

// ---------- Dropping files on the page ----------
// Every file drop is intercepted, because the browser's default is to leave
// the app and open the file. Open dialogs handle their own drops.

const hasFiles = (e: DragEvent): boolean => e.dataTransfer?.types.includes("Files") ?? false;
const canDrop = (): boolean => !!current.onFiles && !document.querySelector("dialog");

window.addEventListener("dragover", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  document.body.classList.toggle("drag-over", canDrop());
});

window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("drag-over");
});

window.addEventListener("drop", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  document.body.classList.remove("drag-over");
  const files = [...(e.dataTransfer?.files ?? [])];
  if (files.length > 0 && canDrop()) current.onFiles?.(files);
});

render();
