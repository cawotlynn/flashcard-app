import { confirmDelete, openForm } from "../dialogs";
import { h, icon, plural, STATUS_LABELS, statusPills } from "../dom";
import { dropzone, openImport } from "../import-dialog";
import { addCard, deleteCard, editCard } from "../store";
import { themeToggle } from "../theme";
import type { Card, Deck, View } from "../types";

const cardFields = (card?: Card) => [
  { name: "front", label: "Question", value: card?.front, required: true, multiline: true },
  { name: "back", label: "Answer", value: card?.back, required: true, multiline: true },
];

const cardRow = (deck: Deck, card: Card, refresh: () => void): HTMLElement =>
  h(
    "li",
    { class: "card-row" },
    h(
      "div",
      { class: "card-row-text" },
      h("p", { class: "card-front" }, card.front),
      h("p", { class: "muted" }, card.back),
    ),
    h(
      "div",
      { class: "card-row-foot" },
      h("span", { class: `pill pill-${card.status}` }, STATUS_LABELS[card.status]),
      h(
        "button",
        {
          type: "button",
          class: "btn-text",
          "aria-label": `Edit card: ${card.front}`,
          onclick: () =>
            openForm({
              title: "Edit card",
              submitLabel: "Save",
              fields: cardFields(card),
              onSubmit: ({ front, back }) => {
                editCard(deck.id, card.id, front, back);
                refresh();
              },
            }),
        },
        "Edit",
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn-text danger",
          "aria-label": `Delete card: ${card.front}`,
          onclick: () =>
            confirmDelete("Delete this card?", card.front, () => {
              deleteCard(deck.id, card.id);
              refresh();
            }),
        },
        "Delete",
      ),
    ),
  );

export const deckView = (deck: Deck, refresh: () => void): View => {
  const promptAddCard = (): void =>
    openForm({
      title: "Add cards",
      submitLabel: "Add card",
      repeat: true,
      fields: cardFields(),
      onSubmit: ({ front, back }) => {
        addCard(deck.id, front, back);
        refresh();
      },
    });

  const promptImport = (files?: File[]): void => openImport({ deck, files, onDone: refresh });

  const hasCards = deck.cards.length > 0;

  const el = h(
    "div",
    { class: "page" },
    h("header", { class: "topbar" }, h("a", { class: "btn-text", href: "#/" }, "← All decks"), themeToggle()),
    h(
      "main",
      {},
      h(
        "section",
        { class: "deck-hero" },
        h("h1", {}, deck.name),
        deck.description !== "" && h("p", { class: "muted" }, deck.description),
        statusPills(deck.cards),
        hasCards && h("a", { class: "btn btn-primary btn-large", href: `#/study/${deck.id}` }, "Practice"),
      ),
      h(
        "div",
        { class: "section-head" },
        h("h2", {}, plural(deck.cards.length, "card")),
        hasCards && h(
          "div",
          { class: "button-row" },
          h("button", { type: "button", class: "btn", onclick: () => promptImport() }, "Import"),
          h("button", { type: "button", class: "btn", onclick: promptAddCard }, "Add card"),
        ),
      ),
      hasCards
        ? h("ul", { class: "card-rows" }, ...deck.cards.map((card) => cardRow(deck, card, refresh)))
        : h(
            "div",
            { class: "empty-deck" },
            h(
              "button",
              { type: "button", class: "btn btn-primary btn-large", onclick: promptAddCard },
              icon("plus"),
              "Add card manually",
            ),
            h("div", { class: "or-divider" }, "or"),
            dropzone(promptImport),
          ),
    ),
  );

  return { el, title: `${deck.name} · Flashcards`, onFiles: promptImport };
};
