import { recordReview } from "../activity";
import { h, plural } from "../dom";
import { getDeck, rateCard, schedule } from "../store";
import type { Card, Deck, Rating, View } from "../types";

const RATINGS: { id: Rating; label: string }[] = [
  { id: "again", label: "Again" },
  { id: "hard", label: "Hard" },
  { id: "good", label: "Good" },
  { id: "easy", label: "Easy" },
];

const shuffled = <T>(items: readonly T[]): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

export const studyView = (deck: Deck): View => {
  const root = h("div", { class: "page page-study" });
  let onKey: (e: KeyboardEvent) => void = () => {};

  const showSummary = (cards: Card[], ratings: Map<string, Rating>): void => {
    onKey = () => {};
    const count = (rating: Rating) => [...ratings.values()].filter((r) => r === rating).length;
    const missed = cards.filter((c) => ratings.get(c.id) === "again");

    // Sessions start from the cards as they are now, including new ratings.
    const restart = (ids: Set<string>) =>
      startSession((getDeck(deck.id)?.cards ?? []).filter((c) => ids.has(c.id)));

    const heading = h("h1", { tabindex: -1 }, "Nice work!");
    root.replaceChildren(
      h(
        "main",
        { class: "summary" },
        h("div", { class: "summary-mark", "aria-hidden": "true" }, "✓"),
        heading,
        h("p", { class: "muted" }, `You finished ${plural(cards.length, "card")} in ${deck.name}.`),
        h(
          "dl",
          { class: "summary-counts" },
          ...RATINGS.map(({ id, label }) =>
            h("div", { class: `rate-${id}` }, h("dt", {}, label), h("dd", {}, String(count(id)))),
          ),
        ),
        h(
          "div",
          { class: "summary-actions" },
          missed.length > 0 &&
            h(
              "button",
              {
                type: "button",
                class: "btn btn-primary btn-large",
                onclick: () => restart(new Set(missed.map((c) => c.id))),
              },
              `Review ${plural(missed.length, "missed card")}`,
            ),
          h(
            "button",
            {
              type: "button",
              class: `btn btn-large ${missed.length > 0 ? "" : "btn-primary"}`,
              onclick: () => restart(new Set(cards.map((c) => c.id))),
            },
            "Practice again",
          ),
          h("a", { class: "btn btn-large", href: "#/" }, "Back to library"),
        ),
      ),
    );
    heading.focus();
  };

  const startSession = (cards: Card[]): void => {
    let order = cards;
    let index = 0;
    let flipped = false;
    const ratings = new Map<string, Rating>();

    const bar = h("div", { class: "progress-fill" });
    const progress = h(
      "div",
      { class: "progress", role: "progressbar", "aria-label": "Cards rated", "aria-valuemin": 0, "aria-valuemax": cards.length },
      bar,
    );
    const stage = h("div", { class: "stage" });
    const counter = h("span", { class: "counter", "aria-live": "polite" });
    const ratingButtons = RATINGS.map(({ id, label }) => {
      const interval = h("small", {});
      const button = h(
        "button",
        { type: "button", class: `rate rate-${id}`, onclick: () => rate(id) },
        label,
        interval,
      );
      return { id, button, interval };
    });
    const ratingBar = h(
      "div",
      { class: "ratings", role: "group", "aria-label": "How well did you know it?" },
      ...ratingButtons.map((r) => r.button),
    );

    let flashcard: HTMLElement;
    let front: HTMLElement;
    let back: HTMLElement;

    const setFlipped = (value: boolean): void => {
      flipped = value;
      flashcard.classList.toggle("flipped", flipped);
      flashcard.setAttribute("aria-label", flipped ? "Answer. Flip to question." : "Question. Flip to answer.");
      front.setAttribute("aria-hidden", String(flipped));
      back.setAttribute("aria-hidden", String(!flipped));
      ratingBar.classList.toggle("visible", flipped);
    };

    const showCard = (): void => {
      const card = order[index];
      // A fresh element per card: reusing one would show the next answer
      // while the card is still turning back over.
      front = h("div", { class: "face face-front" }, h("small", {}, "Question"), h("p", {}, card.front));
      back = h("div", { class: "face face-back" }, h("small", {}, "Answer"), h("p", {}, card.back));
      flashcard = h(
        "div",
        { class: "flashcard", role: "button", tabindex: 0, onclick: () => setFlipped(!flipped) },
        front,
        back,
      );
      stage.replaceChildren(flashcard);
      setFlipped(false);

      for (const { id, button, interval } of ratingButtons) {
        const { intervalDays } = schedule(card, id);
        interval.textContent = intervalDays === 0 ? "Now" : plural(intervalDays, "day");
        button.setAttribute("aria-pressed", String(ratings.get(card.id) === id));
      }
      counter.textContent = `${index + 1} / ${order.length}`;
      bar.style.width = `${(ratings.size / order.length) * 100}%`;
      progress.setAttribute("aria-valuenow", String(ratings.size));
    };

    const navigate = (step: -1 | 1): void => {
      if (order.length < 2) return;
      index = (index + step + order.length) % order.length;
      showCard();
    };

    const rate = (rating: Rating): void => {
      if (!flipped) return;
      const card = order[index];
      rateCard(deck.id, card, rating);
      // Changing a rating is still the same review.
      if (!ratings.has(card.id)) recordReview();
      ratings.set(card.id, rating);

      if (ratings.size === order.length) return showSummary(order, ratings);
      do index = (index + 1) % order.length;
      while (ratings.has(order[index].id));
      showCard();
      flashcard.focus({ preventScroll: true });
    };

    const shuffle = (): void => {
      order = shuffled(order);
      index = order.findIndex((c) => !ratings.has(c.id));
      showCard();
    };

    onKey = (e) => {
      const onControl = (e.target as HTMLElement).closest("button, a") !== null;
      if (e.key === "ArrowLeft") navigate(-1);
      else if (e.key === "ArrowRight") navigate(1);
      else if (e.key === " " && !onControl) {
        if (!e.repeat) setFlipped(!flipped);
      } else if (e.key === "Enter" && e.target === flashcard) {
        if (!e.repeat) setFlipped(!flipped);
      } else if (/^[1-4]$/.test(e.key) && !e.repeat) rate(RATINGS[Number(e.key) - 1].id);
      else return;
      e.preventDefault();
    };

    const single = order.length < 2;
    root.replaceChildren(
      h(
        "header",
        { class: "study-head" },
        h("a", { class: "btn-text", href: `#/deck/${deck.id}` }, "← Exit"),
        h("h1", {}, deck.name),
        counter,
        progress,
      ),
      h(
        "main",
        {},
        stage,
        ratingBar,
        h(
          "div",
          {
            class: "study-nav",
            // After a mouse click, hand focus to the card so Space flips it
            // instead of pressing the same button again.
            onclick: (e) => {
              if ((e as MouseEvent).detail > 0) flashcard.focus({ preventScroll: true });
            },
          },
          h("button", { type: "button", class: "btn", disabled: single, onclick: () => navigate(-1) }, "← Previous"),
          h("button", { type: "button", class: "btn", disabled: single, onclick: shuffle }, "Shuffle"),
          h("button", { type: "button", class: "btn", disabled: single, onclick: () => navigate(1) }, "Next →"),
        ),
        h("p", { class: "hint" }, "Space to flip · ← → to navigate · 1–4 to rate"),
      ),
    );
    showCard();
  };

  startSession(deck.cards);
  return { el: root, title: `Practice: ${deck.name}`, onKey: (e) => onKey(e) };
};
