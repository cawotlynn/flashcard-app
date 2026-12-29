<div align="center">

# Flashcards

**Turn notes, slides and screenshots into flashcards, then study them and watch your progress grow.**

[![Live demo](https://img.shields.io/badge/Live_demo-Open_the_app-7c3aed?style=for-the-badge&logo=vercel&logoColor=white)](https://flashcard-app-ten-psi.vercel.app/)

![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646cff?logo=vite&logoColor=white)
![Tested with Playwright](https://img.shields.io/badge/Tested_with-Playwright-2ead33)

![Dashboard with progress charts above the deck library, in the dark theme](docs/screenshots/dashboard-dark.png)

</div>

A flashcard app that runs entirely in the browser, built with TypeScript and no UI framework. There is no account and no server: decks are saved in your browser, and imported files are read on your device and never uploaded.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/study-question.png" alt="Study mode showing the question side of a card"></td>
    <td width="50%"><img src="docs/screenshots/study-answer.png" alt="Study mode showing the answer with Again, Hard, Good and Easy buttons"></td>
  </tr>
  <tr>
    <td align="center"><b>Study mode: question</b><br>Press Space or click to flip</td>
    <td align="center"><b>Study mode: answer</b><br>Rate it to set when it's due next</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/deck.png" alt="Deck page listing cards with their status and Edit and Delete buttons"></td>
    <td width="50%"><img src="docs/screenshots/import.png" alt="Import window with a drop box and a list of supported file types"></td>
  </tr>
  <tr>
    <td align="center"><b>Deck page</b><br>Every card and its status at a glance</td>
    <td align="center"><b>Import</b><br>Six file formats, all read on your device</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/empty-deck.png" alt="Empty deck with an Add card manually button above a drag-and-drop box"></td>
    <td width="50%"><img src="docs/screenshots/dashboard-light.png" alt="Dashboard and deck library in the light theme"></td>
  </tr>
  <tr>
    <td align="center"><b>Empty deck</b><br>Add a card or drop in a file</td>
    <td align="center"><b>Light theme</b><br>One click to switch</td>
  </tr>
</table>

## Key features

- **Progress dashboard:** a 2×2 grid with an overall mastery ring, a daily goal gauge, a 7-day bar chart and a 12-week study heatmap. The charts are hand-built with CSS and inline SVG.
- **Deck library:** as many decks as you like, each showing its mastery and its New, Learning and Mastered counts.
- **Drag-and-drop import:** drop in a CSV, TXT, PDF, PPTX, PNG or JPG file, then edit the cards before you save them.
- **Study mode:** 3D flip cards with a live progress bar, keyboard shortcuts, and ratings that decide when each card is next due.
- **Light and dark themes:** your choice is remembered.
- **Saved automatically:** decks and progress are kept in localStorage, so they are there when you come back in the same browser.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Flip the card |
| `←` `→` | Previous or next card |
| `1` to `4` | Rate Again, Hard, Good or Easy (after flipping) |

### How files become cards

| File | How cards are made |
| --- | --- |
| CSV | Question and answer columns, with or without a header row |
| TXT | `term - definition` lines, `Q:` / `A:` lines, Anki and Quizlet exports, or plain notes |
| PDF, PPTX | Drafts from headings, slide titles, definitions and sentences |
| PNG, JPG | Drafts from text recognized in the image (English only) |

Scanned PDFs have no text to read, so import their pages as images instead.

## Tech stack

| | |
| --- | --- |
| **Language** | [TypeScript](https://www.typescriptlang.org/), no UI framework |
| **Build tool** | [Vite](https://vite.dev/) |
| **Interface** | Plain CSS and inline SVG |
| **File reading** | [PDF.js](https://mozilla.github.io/pdf.js/), [JSZip](https://stuk.github.io/jszip/) and [Tesseract.js](https://github.com/naptha/tesseract.js), each loaded only when needed |
| **Storage** | Browser localStorage |
| **Tests** | [Playwright](https://playwright.dev/) |
| **Hosting** | [Vercel](https://vercel.com/) |

## Run it locally

You need [Node.js](https://nodejs.org/) 22.13 or newer.

```bash
git clone https://github.com/cawotlynn/flashcard-app.git
cd flashcard-app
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
