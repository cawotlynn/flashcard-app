import type { Deck } from "./types";

const ACTIVITY_KEY = "flashcard-quiz-app:activity";
// Kept apart from the real log, so it can be cleared without touching it.
const SAMPLE_KEY = "flashcard-quiz-app:activity-sample";
const SAMPLE_DAYS = 12 * 7;

export const DAILY_GOAL = 20;

/** Reviews per local calendar day, keyed "YYYY-MM-DD". */
type ActivityLog = Record<string, number>;

export interface DayActivity {
  date: Date;
  count: number;
  isToday: boolean;
  isFuture: boolean;
}

const dayKey = (date: Date): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");

/** Counts calendar days, so daylight saving changes can't skip or repeat one. */
const daysFrom = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

let log: ActivityLog = {};
let sample: ActivityLog = {};

const save = (key: string, value: ActivityLog): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn("Could not save review activity.", err);
  }
};

const load = (key: string): ActivityLog | null => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "null");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch {
    // Unreadable or unavailable: the caller rebuilds it.
  }
  return null;
};

/** The only history from before the log existed: when each card was last studied. */
const logFromCards = (decks: readonly Deck[]): ActivityLog => {
  const log: ActivityLog = {};
  for (const { lastStudiedAt } of decks.flatMap((d) => d.cards)) {
    if (lastStudiedAt === null) continue;
    const key = dayKey(new Date(lastStudiedAt));
    log[key] = (log[key] ?? 0) + 1;
  }
  return log;
};

/** Made-up activity for the days before the first real entry. */
const createSample = (): ActivityLog => {
  const now = new Date();
  const firstReal = Object.keys(log).sort()[0] ?? dayKey(now);
  const result: ActivityLog = {};
  for (let daysAgo = SAMPLE_DAYS; daysAgo > 0; daysAgo--) {
    const key = dayKey(daysFrom(now, -daysAgo));
    if (key >= firstReal) break;
    // About a third of days are off, and activity builds up over time.
    if (Math.random() < 0.35) continue;
    const pace = 1 - (0.6 * daysAgo) / SAMPLE_DAYS;
    result[key] = 1 + Math.floor(Math.random() * 28 * pace);
  }
  return result;
};

/** Loads the log and sample, creating each one the first time. */
export const initActivity = (decks: readonly Deck[]): void => {
  const savedLog = load(ACTIVITY_KEY);
  log = savedLog ?? logFromCards(decks);
  if (!savedLog) save(ACTIVITY_KEY, log);

  // Once cleared, the sample is saved as {}, so it isn't created again.
  const savedSample = load(SAMPLE_KEY);
  sample = savedSample ?? createSample();
  if (!savedSample) save(SAMPLE_KEY, sample);
};

export const hasSample = (): boolean => {
  const oldest = dayKey(getWeeks(SAMPLE_DAYS / 7)[0][0].date);
  return Object.keys(sample).some((key) => key >= oldest);
};

export const clearSample = (): void => {
  sample = {};
  save(SAMPLE_KEY, sample);
};

export const recordReview = (): void => {
  const key = dayKey(new Date());
  log[key] = (log[key] ?? 0) + 1;
  save(ACTIVITY_KEY, log);
};

export const reviewsToday = (): number => log[dayKey(new Date())] ?? 0;

/** Calendar weeks (Monday to Sunday), oldest first and ending with this week. */
export const getWeeks = (count: number): DayActivity[][] => {
  const now = new Date();
  const sinceMonday = (now.getDay() + 6) % 7;
  const todayIndex = (count - 1) * 7 + sinceMonday;
  return Array.from({ length: count }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const index = week * 7 + day;
      const date = daysFrom(now, index - todayIndex);
      const key = dayKey(date);
      return {
        date,
        count: log[key] ?? sample[key] ?? 0,
        isToday: index === todayIndex,
        isFuture: index > todayIndex,
      };
    }),
  );
};
