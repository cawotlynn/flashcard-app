import { initActivity } from "./activity";
import { createStarterDecks } from "./seed";
import type { CardText } from "./parse";
import type { Card, CardStatus, Deck, Rating } from "./types";

const STORAGE_KEY = "flashcard-quiz-app:decks";
const LEGACY_KEY = "flashcard-quiz-app:cards"; // single-deck version of the app
const DAY = 24 * 60 * 60 * 1000;

const newCard = (front: string, back: string): Card => ({
  id: crypto.randomUUID(),
  front,
  back,
  status: "new",
  intervalDays: 0,
  dueAt: Date.now(),
  lastStudiedAt: null,
});

const newDeck = (name: string, description: string, cards: Card[] = []): Deck => ({
  id: crypto.randomUUID(),
  name,
  description,
  createdAt: Date.now(),
  cards,
});

// ---------- Persistence ----------

const save = (): boolean => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, decks }));
    return true;
  } catch (err) {
    console.warn("Could not save decks; changes will be lost on reload.", err);
    return false;
  }
};

/** Reads cards saved by the old single-deck app, if there are any. */
const readLegacyCards = (): Card[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => typeof c?.questionText === "string" && typeof c?.questionAnswer === "string")
      .map((c) => newCard(c.questionText, c.questionAnswer));
  } catch {
    return [];
  }
};

const readSavedDecks = (): Deck[] | null => {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.decks)) return parsed.decks;
  } catch {
    // Falls through to the backup below.
  }
  // Unreadable data: keep a copy, because the next save overwrites it.
  try {
    if (raw) localStorage.setItem(`${STORAGE_KEY}:backup`, raw);
  } catch {
    // Storage is unavailable; nothing to preserve.
  }
  return null;
};

const createInitialDecks = (): Deck[] => {
  const legacy = readLegacyCards();
  const migrated = legacy.length
    ? [newDeck("My Flashcards", "Cards from your original deck.", legacy)]
    : [];
  return [...migrated, ...createStarterDecks()];
};

const saved = readSavedDecks();
let decks: Deck[] = saved ?? createInitialDecks();
if (!saved) save();
initActivity(decks);

// ---------- Reads ----------

export const getDecks = (): readonly Deck[] => decks;

export const getDeck = (id: string): Deck | undefined => decks.find((d) => d.id === id);

export const isDue = (card: Card): boolean => card.dueAt <= Date.now();

export const countByStatus = (cards: Card[]): Record<CardStatus, number> => {
  const counts = { new: 0, learning: 0, mastered: 0 };
  for (const card of cards) counts[card.status]++;
  return counts;
};

export const getOverview = () => {
  const cards = decks.flatMap((d) => d.cards);
  return {
    decks: decks.length,
    cards: cards.length,
    mastered: countByStatus(cards).mastered,
    due: cards.filter(isDue).length,
  };
};

// ---------- Writes ----------
// Decks and cards are replaced, never mutated, so a study session can hold on
// to the cards it started with.

const updateCards = (deckId: string, update: (cards: Card[]) => Card[]): void => {
  decks = decks.map((d) => (d.id === deckId ? { ...d, cards: update(d.cards) } : d));
  save();
};

export const createDeck = (name: string, description: string): Deck => {
  const deck = newDeck(name, description);
  decks = [deck, ...decks];
  save();
  return deck;
};

/** Saves an imported change, or undoes it if it doesn't fit in storage. */
const saveOrUndo = (next: Deck[]): boolean => {
  const previous = decks;
  decks = next;
  if (save()) return true;
  decks = previous;
  return false;
};

/** Creates a deck from imported cards. Returns null if it could not be saved. */
export const importDeck = (name: string, description: string, cards: CardText[]): Deck | null => {
  const deck = newDeck(name, description, cards.map((c) => newCard(c.front, c.back)));
  return saveOrUndo([deck, ...decks]) ? deck : null;
};

/** Adds imported cards to a deck. Returns false if they could not be saved. */
export const importCards = (deckId: string, cards: CardText[]): boolean => {
  const added = cards.map((c) => newCard(c.front, c.back));
  return saveOrUndo(
    decks.map((d) => (d.id === deckId ? { ...d, cards: [...added, ...d.cards] } : d)),
  );
};

export const deleteDeck = (id: string): void => {
  decks = decks.filter((d) => d.id !== id);
  save();
};

export const addCard = (deckId: string, front: string, back: string): void =>
  updateCards(deckId, (cards) => [newCard(front, back), ...cards]);

export const editCard = (deckId: string, cardId: string, front: string, back: string): void =>
  updateCards(deckId, (cards) => cards.map((c) => (c.id === cardId ? { ...c, front, back } : c)));

export const deleteCard = (deckId: string, cardId: string): void =>
  updateCards(deckId, (cards) => cards.filter((c) => c.id !== cardId));

// ---------- Ratings ----------

/** The status and interval a card would get from a rating. */
export const schedule = (
  card: Card,
  rating: Rating,
): Pick<Card, "status" | "intervalDays"> => {
  switch (rating) {
    case "again":
      return { status: "learning", intervalDays: 0 };
    case "hard":
      return { status: "learning", intervalDays: 1 };
    case "good":
      // A new card has to be recalled twice before it counts as mastered.
      return card.status === "new"
        ? { status: "learning", intervalDays: 2 }
        : { status: "mastered", intervalDays: Math.max(4, card.intervalDays * 2) };
    case "easy":
      return { status: "mastered", intervalDays: Math.max(7, card.intervalDays * 3) };
  }
};

/**
 * Rates a card. `card` is its state from when the session began, so changing
 * your mind mid-session replaces the first rating instead of stacking on it.
 */
export const rateCard = (deckId: string, card: Card, rating: Rating): void => {
  const now = Date.now();
  const next = schedule(card, rating);
  updateCards(deckId, (cards) =>
    cards.map((c) =>
      c.id === card.id
        ? { ...c, ...next, dueAt: now + next.intervalDays * DAY, lastStudiedAt: now }
        : c,
    ),
  );
};
