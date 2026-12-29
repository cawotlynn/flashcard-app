import type { Card, CardStatus, Deck } from "./types";

const DAY = 24 * 60 * 60 * 1000;

type SeedCard = [front: string, back: string, status: CardStatus];

const seedCard = ([front, back, status]: SeedCard, now: number): Card => {
  const base = { id: crypto.randomUUID(), front, back, status };
  switch (status) {
    case "new":
      return { ...base, intervalDays: 0, dueAt: now, lastStudiedAt: null };
    case "learning":
      return { ...base, intervalDays: 1, dueAt: now, lastStudiedAt: now - DAY };
    case "mastered":
      return { ...base, intervalDays: 7, dueAt: now + 5 * DAY, lastStudiedAt: now - 2 * DAY };
  }
};

const STARTERS: { name: string; description: string; cards: SeedCard[] }[] = [
  {
    name: "Web Fundamentals",
    description: "Core HTML, CSS and JavaScript concepts.",
    cards: [
      ["What does CSS stand for?", "Cascading Style Sheets", "mastered"],
      ["Which HTML element holds a page's main content?", "<main>", "mastered"],
      ["What is the difference between let and const?", "let can be reassigned; const cannot.", "learning"],
      ["What does event.preventDefault() do?", "Stops the browser's default action for that event.", "learning"],
      ["What does the CSS box model consist of?", "Content, padding, border and margin", "new"],
      ["What does JSON.parse() do?", "Converts a JSON string into a JavaScript value.", "new"],
    ],
  },
  {
    name: "Spanish Basics",
    description: "Everyday words and phrases for beginners.",
    cards: [
      ["Hello", "Hola", "mastered"],
      ["Thank you", "Gracias", "mastered"],
      ["Please", "Por favor", "mastered"],
      ["Where is the bathroom?", "¿Dónde está el baño?", "learning"],
      ["See you tomorrow", "Hasta mañana", "new"],
      ["How much does it cost?", "¿Cuánto cuesta?", "new"],
    ],
  },
  {
    name: "World Capitals",
    description: "Match each country to its capital city.",
    cards: [
      ["Japan", "Tokyo", "mastered"],
      ["Australia", "Canberra", "learning"],
      ["Canada", "Ottawa", "learning"],
      ["Brazil", "Brasília", "new"],
      ["Kenya", "Nairobi", "new"],
    ],
  },
];

export const createStarterDecks = (): Deck[] => {
  const now = Date.now();
  return STARTERS.map(({ name, description, cards }) => ({
    id: crypto.randomUUID(),
    name,
    description,
    createdAt: now,
    cards: cards.map((card) => seedCard(card, now)),
  }));
};
