import { confirmDelete, openForm } from "../dialogs";
import { h, icon, plural, statusPills } from "../dom";
import { openImport } from "../import-dialog";
import { countByStatus, createDeck, deleteDeck, getDecks, getOverview, isDue } from "../store";
import { themeToggle } from "../theme";
import type { Deck, View } from "../types";
import { dashboard } from "./dashboard";

const promptNewDeck = (): void =>
  openForm({
    title: "New deck",
    submitLabel: "Create deck",
    fields: [
      { name: "name", label: "Name", placeholder: "e.g. Biology 101", required: true },
      { name: "description", label: "Description", placeholder: "Optional" },
    ],
    onSubmit: ({ name, description }) => {
      location.hash = `#/deck/${createDeck(name, description).id}`;
    },
  });

const promptImport = (files?: File[]): void =>
  openImport({
    files,
    onDone: (deckId) => {
      location.hash = `#/deck/${deckId}`;
    },
  });

const masteryBar = (deck: Deck): HTMLElement => {
  const total = deck.cards.length;
  const percent = total ? Math.floor((countByStatus(deck.cards).mastered / total) * 100) : 0;
  const fill = h("div", { class: "progress-fill" });
  fill.style.width = `${percent}%`;
  return h(
    "div",
    { class: "mastery" },
    h("div", { class: "progress" }, fill),
    h("span", { class: "muted" }, `${percent}% mastered`),
  );
};

const deckCard = (deck: Deck, refresh: () => void): HTMLElement => {
  const due = deck.cards.filter(isDue).length;
  return h(
    "li",
    { class: "deck-card" },
    h(
      "div",
      { class: "deck-card-head" },
      // The link stretches over the whole card (see .deck-link in style.css).
      h("h3", {}, h("a", { class: "deck-link", href: `#/deck/${deck.id}` }, deck.name)),
      h(
        "button",
        {
          type: "button",
          class: "icon-button danger",
          title: "Delete deck",
          "aria-label": `Delete deck ${deck.name}`,
          onclick: () =>
            confirmDelete(
              `Delete “${deck.name}”?`,
              `This permanently removes the deck and its ${plural(deck.cards.length, "card")}.`,
              () => {
                deleteDeck(deck.id);
                refresh();
              },
            ),
        },
        icon("trash"),
      ),
    ),
    deck.description !== "" && h("p", { class: "muted" }, deck.description),
    masteryBar(deck),
    statusPills(deck.cards),
    h(
      "div",
      { class: "deck-card-foot" },
      h("span", { class: "muted" }, `${plural(deck.cards.length, "card")} · ${due} due`),
      deck.cards.length > 0 &&
        h(
          "a",
          {
            class: "btn btn-primary",
            href: `#/study/${deck.id}`,
            "aria-label": `Practice ${deck.name}`,
          },
          "Practice",
        ),
    ),
  );
};

export const libraryView = (refresh: () => void): View => {
  const decks = getDecks();
  const overview = getOverview();

  const el = h(
    "div",
    { class: "page" },
    h(
      "header",
      { class: "topbar" },
      h("h1", {}, "Flashcards"),
      h(
        "div",
        { class: "button-row" },
        themeToggle(),
        h("button", { type: "button", class: "btn", onclick: () => promptImport() }, "Import"),
        h(
          "button",
          { type: "button", class: "btn btn-primary new-deck", "aria-label": "New deck", onclick: promptNewDeck },
          icon("plus"),
          h("span", {}, "New deck"),
        ),
      ),
    ),
    h(
      "main",
      {},
      dashboard(refresh),
      h(
        "div",
        { class: "section-head" },
        h("h2", {}, "Your decks"),
        h("span", { class: "muted" }, `${plural(overview.decks, "deck")} · ${plural(overview.due, "card")} due`),
      ),
      decks.length === 0 &&
        h("p", { class: "empty" }, "No decks yet. Create one, or drop a file here to import it."),
      h(
        "ul",
        { class: "deck-grid" },
        ...decks.map((deck) => deckCard(deck, refresh)),
        h(
          "li",
          {},
          h("button", { type: "button", class: "new-deck-tile", onclick: promptNewDeck }, icon("plus"), "New deck"),
        ),
      ),
    ),
  );

  return { el, title: "Flashcards", onFiles: promptImport };
};
