export type CardStatus = "new" | "learning" | "mastered";

export type Rating = "again" | "hard" | "good" | "easy";

export interface Card {
  id: string;
  front: string;
  back: string;
  status: CardStatus;
  /** Days until the next review, as of the last rating. */
  intervalDays: number;
  /** Timestamp (ms) from which the card counts as due. */
  dueAt: number;
  lastStudiedAt: number | null;
}

export interface Deck {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  cards: Card[];
}

/** What a route renders. `onKey` receives keydown events while it is on screen. */
export interface View {
  el: HTMLElement;
  title: string;
  onKey?: (e: KeyboardEvent) => void;
  /** Receives files dropped anywhere on the page. */
  onFiles?: (files: File[]) => void;
}
