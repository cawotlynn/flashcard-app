export interface CardText {
  front: string;
  back: string;
}

export interface ParseResult {
  cards: CardText[];
  /** Rows that had text but no usable question/answer pair. */
  skipped: number;
}

const FRONT_HEADERS = ["question", "front", "term", "word", "prompt"];
const BACK_HEADERS = ["answer", "back", "definition", "meaning", "translation"];

const isBlank = (text: string): boolean => text.trim() === "";

/** Splits delimited text into rows, honoring "quoted, fields" and "" escapes. */
const splitDelimited = (text: string, delimiter: string, useQuotes = true): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (useQuotes && char === '"' && isBlank(field)) {
      quoted = true;
      field = "";
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      rows.push([...row, field]);
      row = [];
      field = "";
    } else field += char;
  }

  // A quote that never closes would swallow the rest of the file.
  if (quoted) return splitDelimited(text, delimiter, false);
  rows.push([...row, field]);
  return rows.filter((r) => !r.every(isBlank));
};

/** The most common number of columns, and how many rows have it. */
const commonWidth = (rows: string[][]): { width: number; count: number } => {
  const counts = new Map<number, number>();
  for (const { length } of rows) counts.set(length, (counts.get(length) ?? 0) + 1);
  let best = { width: 0, count: 0 };
  for (const [width, count] of counts) if (count > best.count) best = { width, count };
  return best;
};

/** Tries each delimiter and keeps the one that gives the most regular columns. */
const parseDelimited = (text: string, delimiters: string[]): { rows: string[][]; fit: number } => {
  let best = { rows: [] as string[][], fit: 0 };
  for (const delimiter of delimiters) {
    let rows = splitDelimited(text, delimiter);
    const { width, count } = commonWidth(rows);
    const fit = width < 2 ? 0 : count / rows.length;
    // In a two-column file, extra columns come from an unquoted delimiter in
    // the answer, so join them back together instead of dropping text.
    if (width === 2) {
      rows = rows.map((r) => (r.length > 2 ? [r[0], r.slice(1).join(delimiter)] : r));
    }
    if (fit > best.fit) best = { rows, fit };
  }
  return best;
};

const rowsToCards = (rows: string[][]): ParseResult => {
  const header = (rows[0] ?? []).map((cell) => cell.trim().toLowerCase());
  let front = header.findIndex((cell) => FRONT_HEADERS.includes(cell));
  let back = header.findIndex((cell) => BACK_HEADERS.includes(cell));
  const hasHeader = front !== -1 && back !== -1;
  if (!hasHeader) [front, back] = [0, 1];

  const body = hasHeader ? rows.slice(1) : rows;
  const cards = body
    .map((r) => ({ front: (r[front] ?? "").trim(), back: (r[back] ?? "").trim() }))
    .filter((card) => card.front && card.back);
  return { cards, skipped: body.length - cards.length };
};

/** "Q: ..." / "A: ..." pairs. Either part may continue over several lines. */
export const parseQuestionAnswer = (lines: string[]): string[][] => {
  const rows: string[][] = [];
  for (const line of lines) {
    const question = /^\s*q(?:uestion)?\s*\d*\s*:(.*)$/i.exec(line);
    const answer = /^\s*a(?:nswer)?\s*\d*\s*:(.*)$/i.exec(line);
    const row = rows.at(-1);
    if (question) rows.push([question[1]]);
    else if (answer && row?.length === 1) row.push(answer[1]);
    else if (row) row[row.length - 1] += `\n${line}`;
  }
  return rows;
};

/** One card per line, such as "term - definition" or "term: definition". */
const LINE_SEPARATORS = [/\s*::\s*/, /\s+\|\s+/, /\s+[-–—]\s+/, /\s+=\s+/, /:\s+/];

const parseLines = (lines: string[]): string[][] | null => {
  let best: { separator: RegExp; count: number } | null = null;
  for (const separator of LINE_SEPARATORS) {
    const count = lines.filter((line) => separator.test(line)).length;
    if (count >= lines.length * 0.8 && count > (best?.count ?? 0)) best = { separator, count };
  }
  if (!best) return null;
  const { separator } = best;
  return lines.map((line) => {
    const match = separator.exec(line);
    return match
      ? [line.slice(0, match.index), line.slice(match.index + match[0].length)]
      : [line];
  });
};

/** Blocks split by blank lines: the first line is the question, the rest the answer. */
const parseBlocks = (text: string): string[][] | null => {
  const blocks = text.trim().split(/\n\s*\n/).map((block) => block.trim().split("\n"));
  // Without blank lines, the text is a list of lines rather than one big card.
  if (blocks.length === 1) return null;
  const usable = blocks.filter((block) => block.length > 1);
  if (usable.length < blocks.length / 2) return null;
  return blocks.map(([first, ...rest]) => (rest.length ? [first, rest.join("\n")] : [first]));
};

const parseText = (text: string): string[][] => {
  const lines = text.split("\n").filter((line) => !isBlank(line));

  const pairs = parseQuestionAnswer(text.split("\n"));
  if (pairs.some((row) => row.length === 2)) return pairs;

  // Anki and Quizlet export tab-separated text.
  if (lines.filter((line) => line.includes("\t")).length >= lines.length / 2) {
    return parseDelimited(text, ["\t"]).rows;
  }

  const byLine = parseLines(lines) ?? parseBlocks(text);
  if (byLine) return byLine;

  const delimited = parseDelimited(text, [";", ","]);
  return delimited.fit >= 0.8 ? delimited.rows : lines.map((line) => [line]);
};

export const parseCards = (fileName: string, content: string): ParseResult => {
  const text = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    // Settings lines at the top of Anki exports, such as "#separator:tab".
    .replace(/^(?:#[a-z ]+:.*(?:\n|$))+/i, "");
  if (isBlank(text)) return { cards: [], skipped: 0 };

  const isTable = /\.(csv|tsv)$/i.test(fileName);
  return rowsToCards(isTable ? parseDelimited(text, ["\t", ";", ","]).rows : parseText(text));
};

/** Decodes a file as UTF-8 or UTF-16, falling back to Excel's older Windows encoding. */
export const decodeText = (bytes: Uint8Array): string => {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
};
