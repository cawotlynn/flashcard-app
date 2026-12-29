import { expect, test } from "@playwright/test";
import { draftCards } from "../src/draft";
import { decodeText, parseCards } from "../src/parse";

const pairs = (file: string, text: string) => parseCards(file, text).cards.map((c) => [c.front, c.back]);
const drafts = (title: string, text: string) =>
  draftCards([{ title, lines: text.split("\n") }]).cards.map((c) => [c.front, c.back]);

const AB = [["a", "b"], ["c", "d"]];

const FILES: [name: string, file: string, text: string, expected: string[][]][] = [
  ["CSV", "x.csv", "a,b\r\nc,d\r\n", AB],
  ["CSV with reordered headers", "x.csv", "id,Answer,Question\n1,b,a\n2,d,c", AB],
  ["CSV with quotes", "x.csv", '"a, ""x""","l1\nl2"\nc,d', [['a, "x"', "l1\nl2"], ["c", "d"]]],
  ["CSV with unquoted commas in an answer", "x.csv", "a,b\nc,d\nq,x, y, z", [...AB, ["q", "x, y, z"]]],
  ["CSV with an unclosed quote", "x.csv", 'a,"b\nc,d', [["a", '"b'], ["c", "d"]]],
  ["semicolon CSV", "x.csv", "a;b\nc;d", AB],
  ["CSV with a byte order mark", "x.csv", "\uFEFFquestion,answer\na,b\nc,d", AB],
  ["Anki export", "x.txt", "#separator:tab\n#html:true\na\tb\nc\td", AB],
  ["term - definition", "x.txt", "well-known - b - e\nc – d", [["well-known", "b - e"], ["c", "d"]]],
  ["term: definition", "x.txt", "a: b\nc: d", AB],
  ["Q: and A: lines", "x.txt", "Q: a\nA: b\nmore\n\nQ2: c\nA2: d", [["a", "b\nmore"], ["c", "d"]]],
  ["blocks split by blank lines", "x.txt", "a, x?\nb\n\nc\nd\ne", [["a, x?", "b"], ["c", "d\ne"]]],
  ["comma-separated TXT", "x.txt", "a,b\nc,d", AB],
];
for (const [name, file, text, expected] of FILES) {
  test(`parses ${name}`, () => expect(pairs(file, text)).toEqual(expected));
}

test("counts rows without a full pair", () => {
  expect(parseCards("x.csv", "a,b\nonly\n,z\nc,d\n\n").skipped).toBe(2);
  expect(parseCards("x.txt", "one line\nanother line\nthird")).toEqual({ cards: [], skipped: 3 });
  expect(parseCards("x.txt", " \n")).toEqual({ cards: [], skipped: 0 });
});

test("decodes Windows-1252 and UTF-16", () => {
  expect(decodeText(Uint8Array.of(0x65, 0xf1))).toBe("eñ");
  expect(decodeText(Uint8Array.of(0xff, 0xfe, 0x61, 0))).toBe("a");
});

const DRAFTS: [name: string, title: string, text: string, expected: string[][]][] = [
  ["a titled list", "Causes", "• One\n• Two", [["Causes", "One\nTwo"]]],
  ["Q: and A: lines", "Quiz", "Q: a?\nA: b\nQ: c?\nA: d", [["a?", "b"], ["c?", "d"]]],
  [
    "definitions with a wrapped line",
    "Terms",
    "• Osmosis: movement of water\n• Diffusion - spread of particles\nacross a gradient",
    [["Osmosis", "movement of water"], ["Diffusion", "spread of particles across a gradient"]],
  ],
  [
    "numbered questions",
    "",
    "1. What is DNA?\nA molecule.\n2. What is RNA?\nAnother molecule.",
    [["What is DNA?", "A molecule."], ["What is RNA?", "Another molecule."]],
  ],
  [
    "defining sentences",
    "",
    "The mitochondria are the powerhouse\nof the cell.",
    [["What are the mitochondria?", "The mitochondria are the powerhouse of the cell."]],
  ],
  [
    "sentence pairs",
    "",
    "Rome fell in the fifth century. Historians debate the causes.",
    [["Rome fell in the fifth century.", "Historians debate the causes."]],
  ],
  ["hyphenated line breaks", "T", "The photo-\nsynthesis thing", [["T", "The photosynthesis thing"]]],
];
for (const [name, title, text, expected] of DRAFTS) {
  test(`drafts cards from ${name}`, () => expect(drafts(title, text)).toEqual(expected));
}

test("skips a section with only a title", () => {
  expect(draftCards([{ title: "Intro", lines: [] }])).toEqual({ cards: [], skipped: 1 });
});
