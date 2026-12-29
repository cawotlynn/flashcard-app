import { openDialog } from "./dialogs";
import { h, icon, plural } from "./dom";
import { draftCards } from "./draft";
import { ExtractError, extractSections } from "./extract";
import type { Report } from "./extract";
import { decodeText, parseCards } from "./parse";
import type { CardText, ParseResult } from "./parse";
import { importCards, importDeck } from "./store";
import type { Deck } from "./types";

const TEXT_TYPES = [".csv", ".tsv", ".txt"];
const DOCUMENT_TYPES = [".pdf", ".pptx", ".png", ".jpg", ".jpeg"];
const FILE_TYPES = [...TEXT_TYPES, ...DOCUMENT_TYPES];
const TYPE_NAMES = "CSV, TXT, PDF, PPTX, PNG or JPG";

const MAX_TEXT_MB = 2; // localStorage holds roughly 5 MB in total
const MAX_DOCUMENT_MB = 50;
/** Editable cards are added to the page in batches, to keep big imports fast. */
const PREVIEW_BATCH = 25;

interface FileResult extends ParseResult {
  notes: string[];
}

const hasType = (file: File, types: string[]): boolean =>
  types.some((type) => file.name.toLowerCase().endsWith(type));

const readFile = async (file: File, report: Report, signal: AbortSignal): Promise<FileResult> => {
  if (hasType(file, DOCUMENT_TYPES)) {
    const { sections, note } = await extractSections(file, report, signal);
    const { cards, skipped } = draftCards(sections);
    return {
      cards,
      skipped,
      notes: [
        "These are drafts, so check them before importing.",
        ...(note ? [note] : []),
        ...(skipped ? [`Skipped ${plural(skipped, "section")} without enough text for a card.`] : []),
      ],
    };
  }

  const text = decodeText(new Uint8Array(await file.arrayBuffer()));
  const { cards, skipped } = parseCards(file.name, text);
  if (cards.length === 0 && hasType(file, [".txt"])) {
    // Not a card list, so treat it as notes.
    const drafts = draftCards([{ title: "", lines: text.split(/\r\n?|\n/) }]);
    return { ...drafts, notes: ["These are drafts, so check them before importing."] };
  }
  return {
    cards,
    skipped,
    notes: skipped ? [`Skipped ${plural(skipped, "row")} without both a question and an answer.`] : [],
  };
};

interface ImportOptions {
  /** Add to this deck. Without it, the import creates a new deck. */
  deck?: Deck;
  /** Files already dropped or chosen, to go straight to the preview. */
  files?: File[];
  onDone: (deckId: string) => void;
}

/** Drops cards that repeat within the file or already exist in the deck. */
const removeDuplicates = (cards: CardText[], existing: CardText[]): CardText[] => {
  const key = ({ front, back }: CardText) => JSON.stringify([front, back]);
  const seen = new Set(existing.map(key));
  return cards.filter((card) => !seen.has(key(card)) && seen.add(key(card)));
};

/**
 * A drop box that also opens the file picker. It only handles picking: drops
 * are caught by whatever surrounds it (the import dialog, or the page itself).
 */
export const dropzone = (onFiles: (files: File[]) => void): HTMLElement => {
  const input = h("input", {
    type: "file",
    class: "file-input",
    accept: FILE_TYPES.join(","),
    onchange: () => {
      const files = [...(input.files ?? [])];
      input.value = ""; // so choosing the same file again still counts as a change
      onFiles(files);
    },
  });
  return h(
    "label",
    { class: "dropzone" },
    input,
    h("strong", {}, "Drop a file here or click to browse"),
    h("span", { class: "muted" }, TYPE_NAMES),
  );
};

export const openImport = ({ deck, files, onDone }: ImportOptions): void => {
  const body = h("div", {});
  const dialog = openDialog(deck ? `Import into ${deck.name}` : "Import a deck", body);

  const cancelButton = () =>
    h("button", { type: "button", class: "btn", onclick: () => dialog.close() }, "Cancel");

  /** The import in progress, if any. Starting another or closing cancels it. */
  let job: AbortController | null = null;
  let edited = false;

  const showPicker = (error = ""): void => {
    job?.abort();
    edited = false;
    dialog.classList.remove("dialog-wide");
    body.replaceChildren(
      dropzone(loadFiles),
      h("p", { class: "form-message error", role: "alert" }, error),
      h(
        "div",
        { class: "import-help" },
        h("p", {}, h("strong", {}, "CSV: "), "question in the first column, answer in the second."),
        h("p", {}, h("strong", {}, "TXT: "), "one card per line, like “term - definition”, or Q: and A: lines."),
        h("p", {}, h("strong", {}, "PDF, PPTX, images: "), "draft cards are made from the text. Images need to be in English."),
        h("p", {}, "Files are read on this device and never uploaded."),
      ),
      h("div", { class: "dialog-actions" }, cancelButton()),
    );
  };

  /** Shows a progress bar and returns the function that updates it. */
  const showProgress = (fileName: string): Report => {
    const label = h("p", { role: "status" });
    const fill = h("div", { class: "progress-fill" });
    const bar = h("div", { class: "progress", role: "progressbar", "aria-label": `Reading ${fileName}` }, fill);
    body.replaceChildren(
      h("div", { class: "import-progress" }, h("p", { class: "muted" }, fileName), bar, label),
      h(
        "div",
        { class: "dialog-actions" },
        h("button", { type: "button", class: "btn", onclick: () => showPicker() }, "Cancel"),
      ),
    );
    return (text, fraction) => {
      if (label.textContent !== text) label.textContent = text;
      bar.classList.toggle("indeterminate", fraction === null);
      fill.style.width = fraction === null ? "" : `${fraction * 100}%`;
      if (fraction === null) bar.removeAttribute("aria-valuenow");
      else bar.setAttribute("aria-valuenow", String(Math.round(fraction * 100)));
    };
  };

  const showPreview = (fileName: string, found: CardText[], notes: string[]): void => {
    dialog.classList.add("dialog-wide");
    const cards = found.map((card) => ({ ...card }));
    const nameInput = h("input", { type: "text", id: "import-name", autocomplete: "off" });
    nameInput.value = fileName.replace(/\.[^.]+$/, "");
    const message = h("p", { class: "form-message error", role: "alert" });
    const list = h("ul", { class: "import-preview" });
    const submitButton = h("button", { type: "submit", class: "btn btn-primary" });
    const moreButton = h("button", { type: "button", class: "btn", onclick: () => showMore() });
    let shown = 0;

    const update = (): void => {
      submitButton.textContent = `Import ${plural(cards.length, "card")}`;
      submitButton.disabled = cards.length === 0;
      const hidden = cards.length - shown;
      moreButton.hidden = hidden === 0;
      moreButton.textContent = `Show ${Math.min(hidden, PREVIEW_BATCH)} more of ${hidden}`;
    };

    const editor = (card: CardText, side: keyof CardText, label: string): HTMLTextAreaElement => {
      const input = h("textarea", {
        rows: side === "front" ? 1 : 2,
        class: `edit-${side}`,
        "aria-label": label,
        placeholder: label,
        oninput: () => {
          card[side] = input.value;
          edited = true;
        },
      });
      input.value = card[side];
      return input;
    };

    const cardItem = (card: CardText): HTMLElement => {
      const item = h(
        "li",
        {},
        h("div", { class: "edit-fields" }, editor(card, "front", "Question"), editor(card, "back", "Answer")),
        h(
          "button",
          {
            type: "button",
            class: "icon-button danger",
            title: "Remove card",
            "aria-label": "Remove card",
            onclick: () => {
              const neighbor = item.nextElementSibling ?? item.previousElementSibling;
              cards.splice(cards.indexOf(card), 1);
              shown--;
              edited = true;
              item.remove();
              update();
              (neighbor?.querySelector("button") ?? changeButton).focus();
            },
          },
          icon("trash"),
        ),
      );
      return item;
    };

    const showMore = (): void => {
      const batch = cards.slice(shown, shown + PREVIEW_BATCH);
      const items = batch.map(cardItem);
      list.append(...items);
      shown += batch.length;
      update();
      if (shown > batch.length) items[0]?.querySelector("textarea")?.focus();
    };

    const submit = (e: Event): void => {
      e.preventDefault();
      const name = nameInput.value.trim();
      if (!deck && !name) {
        message.textContent = "Deck name is required.";
        nameInput.focus();
        return;
      }
      const blank = [...list.querySelectorAll("textarea")].find((input) => !input.value.trim());
      if (blank) {
        message.textContent = "Every card needs a question and an answer. Fill this one in or remove it.";
        blank.focus();
        return;
      }
      const final = cards.map(({ front, back }) => ({ front: front.trim(), back: back.trim() }));
      const deckId = deck
        ? importCards(deck.id, final) && deck.id
        : importDeck(name, `Imported from ${fileName}`, final)?.id;
      if (!deckId) {
        message.textContent = "There isn't enough browser storage for these cards. Nothing was imported.";
        return;
      }
      dialog.close();
      onDone(deckId);
    };

    const changeButton = h("button", { type: "button", class: "btn", onclick: () => showPicker() }, "Change file");
    body.replaceChildren(
      h(
        "form",
        { onsubmit: submit, novalidate: true },
        !deck && h("div", { class: "field" }, h("label", { for: "import-name" }, "Deck name"), nameInput),
        h("p", { class: "muted" }, [`Found ${plural(cards.length, "card")} in ${fileName}.`, ...notes].join(" ")),
        list,
        moreButton,
        message,
        h("div", { class: "dialog-actions" }, changeButton, submitButton),
      ),
    );
    showMore();
    submitButton.focus();
  };

  const loadFile = async (chosen: File): Promise<void> => {
    if (!hasType(chosen, FILE_TYPES)) {
      return showPicker(`${chosen.name} can't be imported. Use a ${TYPE_NAMES} file.`);
    }
    const limit = hasType(chosen, TEXT_TYPES) ? MAX_TEXT_MB : MAX_DOCUMENT_MB;
    if (chosen.size > limit * 1024 * 1024) {
      return showPicker(`${chosen.name} is larger than the ${limit} MB limit.`);
    }

    job?.abort();
    const current = new AbortController();
    job = current;
    const report = showProgress(chosen.name);
    report("Opening file", null);

    let result: FileResult;
    try {
      result = await readFile(chosen, report, current.signal);
    } catch (err) {
      if (current.signal.aborted) return;
      if (err instanceof ExtractError) return showPicker(err.message);
      console.error(err);
      return showPicker(`${chosen.name} couldn't be read. It may be damaged, or not really a ${chosen.name.split(".").pop()?.toUpperCase()} file.`);
    }
    if (current.signal.aborted) return;

    const { cards, notes } = result;
    if (cards.length === 0) return showPicker(`No text that could become cards was found in ${chosen.name}.`);
    const unique = removeDuplicates(cards, deck?.cards ?? []);
    if (unique.length === 0) return showPicker(`Every card in ${chosen.name} is already in this deck.`);

    const duplicates = cards.length - unique.length;
    showPreview(chosen.name, unique, [
      ...notes,
      ...(duplicates ? [`Skipped ${plural(duplicates, "duplicate")}.`] : []),
    ]);
  };

  const loadFiles = (chosen: File[]): void => {
    if (chosen.length === 0) return;
    // A stray drop shouldn't throw away edits; "Change file" is the way out.
    if (edited) return;
    if (chosen.length > 1) showPicker("Import one file at a time.");
    else void loadFile(chosen[0]);
  };

  // The backdrop belongs to the dialog, so a drop anywhere on screen lands here.
  dialog.addEventListener("dragover", () => dialog.classList.add("drag-over"));
  dialog.addEventListener("dragleave", (e) => {
    if (!dialog.contains(e.relatedTarget as Node | null)) dialog.classList.remove("drag-over");
  });
  dialog.addEventListener("drop", (e) => {
    dialog.classList.remove("drag-over");
    loadFiles([...(e.dataTransfer?.files ?? [])]);
  });

  dialog.addEventListener("close", () => job?.abort());

  showPicker();
  if (files) loadFiles(files);
};
