import { parseQuestionAnswer } from "./parse";
import type { CardText, ParseResult } from "./parse";

/** Text found under one heading or on one slide. Blank lines separate paragraphs. */
export interface Section {
  title: string;
  lines: string[];
}

const BULLET = /^\s*(?:[•●○▪◦‣∙·*–-]|\d{1,2}[.)])\s+/;
const DEFINITION = /^(.{1,60}?)(?:\s*::\s*|\s+[-–—=]\s+|:\s+)(\S.*)$/;
/** Longer slides and sections are split into sentences instead of one card. */
const MAX_ANSWER = 700;
const MIN_SENTENCE = 20;

const splitDefinition = (line: string): CardText | null => {
  const match = DEFINITION.exec(line);
  if (!match || match[1].split(/\s+/).length > 8 || /[.?!]\s/.test(match[1])) return null;
  return { front: match[1].trim(), back: match[2].trim() };
};

/** Removes bullets and rejoins lines that were only wrapped to fit the page. */
const cleanLines = (lines: string[]): string[] => {
  const result: string[] = [];
  for (const raw of lines) {
    const text = raw.replace(BULLET, "").trim();
    const previous = result.at(-1);
    const continues =
      previous &&
      text &&
      !BULLET.test(raw) &&
      !splitDefinition(text) &&
      (/^[a-z(]/.test(text) || /[,;]$/.test(previous) || /[a-z]-$/.test(previous));
    if (!continues) result.push(text);
    else if (/[a-z]-$/.test(previous) && /^[a-z]/.test(text)) {
      result[result.length - 1] = previous.slice(0, -1) + text;
    } else result[result.length - 1] = `${previous} ${text}`;
  }
  return result;
};

const fromQuestionAnswer = (lines: string[]): CardText[] =>
  parseQuestionAnswer(lines)
    .filter((row) => row.length === 2)
    .map(([front, back]) => ({ front: front.trim(), back: back.trim() }));

/** Lines ending in "?" with the lines after each one as its answer. */
const fromQuestionLines = (lines: string[]): CardText[] => {
  const cards: CardText[] = [];
  for (const line of lines) {
    const current = cards.at(-1);
    if (line.endsWith("?")) cards.push({ front: line, back: "" });
    else if (current) current.back = current.back ? `${current.back}\n${line}` : line;
  }
  const answered = cards.filter((card) => card.back);
  return answered.length >= 2 || lines[0]?.endsWith("?") ? answered : [];
};

/** "Term: definition" or "term - definition" lines, when most lines look like that. */
const fromDefinitions = (lines: string[], hasTitle: boolean): CardText[] => {
  const matches = lines.map(splitDefinition);
  const count = matches.filter(Boolean).length;
  const isList = count >= 2 && count >= lines.length / 2;
  const isSingle = !hasTitle && lines.length === 1 && count === 1;
  if (!isList && !isSingle) return [];

  const cards: CardText[] = [];
  matches.forEach((match, i) => {
    const current = cards.at(-1);
    if (match) cards.push(match);
    else if (current) current.back += `\n${lines[i]}`;
  });
  return cards;
};

/** Turns "Osmosis is the movement of..." into "What is osmosis?". */
const questionFor = (sentence: string): string | null => {
  const match = /^((?:An?|The)\s+)?([\p{L}\d][\p{L}\d\s'’()-]{1,50}?)\s+(is|are|means|refers to)\s+\S/u.exec(sentence);
  if (!match) return null;
  const [, article = "", term, verb] = match;
  if (term.split(/\s+/).length > 5) return null;
  if (/^(it|this|that|these|those|they|there|here|he|she|we|you|i|what|which|who|one|some|many|most)\b/i.test(term)) return null;
  const subject = article.toLowerCase() + term;
  if (verb === "means") return `What does ${subject} mean?`;
  return verb === "are" ? `What are ${subject}?` : `What is ${subject}?`;
};

/** Plain prose: definitions become questions, and other sentences are paired up. */
const fromSentences = (lines: string[]): CardText[] => {
  const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
  const sentences = lines
    .join("\n")
    .split(/\n{2,}/)
    .flatMap((paragraph) => [...segmenter.segment(paragraph.replace(/\s+/g, " "))])
    .map(({ segment }) => segment.trim())
    .filter((sentence) => sentence.length >= MIN_SENTENCE);

  const cards: CardText[] = [];
  for (let i = 0; i < sentences.length; i++) {
    const question = questionFor(sentences[i]);
    if (question) cards.push({ front: question, back: sentences[i] });
    else if (i + 1 < sentences.length) cards.push({ front: sentences[i], back: sentences[++i] });
  }
  return cards;
};

const draftSection = ({ title, lines: raw }: Section): CardText[] => {
  const pairs = fromQuestionAnswer(raw);
  if (pairs.length > 0) return pairs;

  const lines = cleanLines(raw);
  const filled = lines.filter(Boolean);
  const listed = fromQuestionLines(filled);
  if (listed.length > 0) return listed;
  const definitions = fromDefinitions(filled, title !== "");
  if (definitions.length > 0) return definitions;

  const body = filled.join("\n");
  if (title && body && body.length <= MAX_ANSWER) return [{ front: title, back: body }];
  return fromSentences(lines);
};

/** Makes draft cards from extracted text, using the best structure in each section. */
export const draftCards = (sections: Section[]): ParseResult => {
  const cards: CardText[] = [];
  let skipped = 0;
  for (const section of sections) {
    const drafts = draftSection(section).filter((card) => card.front && card.back);
    if (drafts.length === 0) skipped++;
    cards.push(...drafts);
  }
  return { cards, skipped };
};
