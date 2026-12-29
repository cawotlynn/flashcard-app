import { h } from "./dom";

interface Field {
  name: string;
  label: string;
  value?: string;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
}

interface FormOptions {
  title: string;
  fields: Field[];
  submitLabel: string;
  /** Keep the dialog open and clear it after each submit, for adding several. */
  repeat?: boolean;
  onSubmit: (values: Record<string, string>) => void;
}

export const openDialog = (title: string, ...content: Node[]): HTMLDialogElement => {
  const dialog = h("dialog", { "aria-label": title }, h("h2", {}, title), ...content);
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
};

export const openForm = ({ title, fields, submitLabel, repeat, onSubmit }: FormOptions): void => {
  const inputs = fields.map((field) => {
    const props = {
      id: `field-${field.name}`,
      placeholder: field.placeholder ?? "",
      autocomplete: "off",
    };
    const input = field.multiline
      ? h("textarea", { ...props, rows: 3 })
      : h("input", { ...props, type: "text" });
    input.value = field.value ?? "";
    return { field, input };
  });

  const message = h("p", { class: "form-message", role: "status" });

  const submit = (e: Event): void => {
    e.preventDefault();
    const missing = inputs.find(({ field, input }) => field.required && !input.value.trim());
    if (missing) {
      message.textContent = `${missing.field.label} is required.`;
      message.classList.add("error");
      missing.input.focus();
      return;
    }

    onSubmit(Object.fromEntries(inputs.map(({ field, input }) => [field.name, input.value.trim()])));

    if (!repeat) return dialog.close();
    for (const { input } of inputs) input.value = "";
    message.textContent = "Added. Enter another, or choose Done.";
    message.classList.remove("error");
    inputs[0].input.focus();
  };

  const form = h(
    "form",
    { onsubmit: submit, novalidate: true },
    ...inputs.map(({ field, input }) =>
      h("div", { class: "field" }, h("label", { for: input.id }, field.label), input),
    ),
    message,
    h(
      "div",
      { class: "dialog-actions" },
      h("button", { type: "button", class: "btn", onclick: () => dialog.close() }, repeat ? "Done" : "Cancel"),
      h("button", { type: "submit", class: "btn btn-primary" }, submitLabel),
    ),
  );

  const dialog = openDialog(title, form);
  inputs[0].input.focus();
};

export const confirmDelete = (title: string, message: string, onConfirm: () => void): void => {
  const dialog = openDialog(
    title,
    h("p", { class: "muted" }, message),
    h(
      "div",
      { class: "dialog-actions" },
      h("button", { type: "button", class: "btn", onclick: () => dialog.close() }, "Cancel"),
      h(
        "button",
        {
          type: "button",
          class: "btn btn-danger",
          onclick: () => {
            dialog.close();
            onConfirm();
          },
        },
        "Delete",
      ),
    ),
  );
};
