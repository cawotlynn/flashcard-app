# Flashcards

A flashcard study app that runs entirely in the browser. Create decks by hand, or turn your notes, slides and screenshots into draft cards, then study them and track your progress.

There is no account and no server. Decks and progress are saved in your browser's localStorage, and imported files are read on your device and never uploaded.

## Features

**Decks**

- Create and delete decks, and add, edit and delete cards
- New, Learning and Mastered status for every card
- Starter decks on first launch

**Study mode**

- 3D flip cards with a live progress bar
- Again, Hard, Good and Easy ratings that set each card's status and next due date
- Shuffle, and a summary at the end with the option to review missed cards

| Key | Action |
| --- | --- |
| `Space` | Flip the card |
| `←` `→` | Previous or next card |
| `1` to `4` | Rate Again, Hard, Good or Easy (after flipping) |

**Dashboard**

- Overall mastery, daily goal, 7-day activity and a 12-week study heatmap
- Dark and light themes
- Responsive layout for phones and desktops

**Import**

Drag a file anywhere onto the library or a deck. You can edit or remove every card before importing.

| File | How cards are made |
| --- | --- |
| CSV, TSV | Question and answer columns, with or without a header row |
| TXT | `term - definition` lines, `Q:` / `A:` lines, Anki and Quizlet exports, or plain notes |
| PDF, PPTX | Drafts from headings, slide titles, definitions and sentences |
| PNG, JPG | Drafts from text recognized in the image (English only) |

Scanned PDFs have no text to read, so import their pages as images instead. Older `.ppt` files need to be saved as `.pptx` first.

## Tech stack

- [TypeScript](https://www.typescriptlang.org/), with no UI framework
- [Vite](https://vite.dev/) for development and builds
- Plain CSS and inline SVG for the interface and charts
- [PDF.js](https://mozilla.github.io/pdf.js/), [JSZip](https://stuk.github.io/jszip/) and [Tesseract.js](https://github.com/naptha/tesseract.js) for reading files, each loaded only when needed
- [Playwright](https://playwright.dev/) for tests

## Getting started

You need [Node.js](https://nodejs.org/) 22.13 or newer.

```bash
npm install
npm run dev
```

Then open the address shown in the terminal, usually <http://localhost:5173>.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Checks types and builds the site into `dist` |
| `npm run preview` | Serves the production build locally |
| `npm test` | Builds the app and runs the tests (needs Google Chrome installed) |

## Deployment

The build is a static site, so any static host works. On [Vercel](https://vercel.com/), import the repository and keep the detected Vite settings:

- Build command: `npm run build`
- Output directory: `dist`

No environment variables or rewrite rules are needed, because pages use hash URLs such as `#/deck/...`.

## Project structure

```
src/
  main.ts            Routing, keyboard events and page-wide file drops
  store.ts           Decks, cards, ratings and saving
  activity.ts        Daily review log
  views/             Library, deck, study, dashboard and heatmap
  import-dialog.ts   Import window with the editable preview
  parse.ts           CSV and TXT parsing
  draft.ts           Draft cards from extracted text
  extract/           PDF, PPTX and image readers
  style.css          Styles and theme colors
tests/               Playwright tests and sample files
```
