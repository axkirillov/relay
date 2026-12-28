import { EditorSelection, EditorState } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, lineNumbers } from "@codemirror/view";

import type { FileReference } from "./filelink.ts";
import { languageForPath } from "./languages.ts";
import { markdownHighlight, theme } from "./theme.ts";

const previewTheme = EditorView.theme({
  ".cm-scroller": { maxWidth: "none" },
  ".cm-content": { padding: "0" },
  ".cm-relay-preview-line": { backgroundColor: "color-mix(in srgb, var(--ref) 18%, transparent)" },
});

export function filePreview(note: (text: string) => void, focusEditor: () => void) {
  const dialog = document.getElementById("preview-dialog") as HTMLDialogElement;
  const title = document.getElementById("preview-title")!;
  const body = document.getElementById("preview-body")!;
  const close = document.getElementById("preview-close") as HTMLButtonElement;
  let shown: EditorView | null = null;
  let latest = 0;

  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    shown?.destroy();
    shown = null;
    focusEditor();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (!shown || event.metaKey || event.altKey) return;
    const scroller = shown.scrollDOM;
    const row = shown.defaultLineHeight;
    const page = scroller.clientHeight;
    if (event.ctrlKey) {
      if (event.key === "d") scroller.scrollTop += page / 2;
      else if (event.key === "u") scroller.scrollTop -= page / 2;
      else return;
    } else if (event.key === "j" || event.key === "ArrowDown") scroller.scrollTop += row;
    else if (event.key === "k" || event.key === "ArrowUp") scroller.scrollTop -= row;
    else if (event.key === "g") scroller.scrollTop = 0;
    else if (event.key === "G") scroller.scrollTop = scroller.scrollHeight;
    else if (event.key === "q" || event.key === "K") dialog.close();
    else return;
    event.preventDefault();
    event.stopPropagation();
  });

  const open = async (reference: FileReference) => {
    const request = ++latest;
    let file: { path: string; text: string };
    try {
      const answer = await fetch("/preview", { method: "POST", body: reference.path });
      if (!answer.ok) return note(await answer.text());
      file = await answer.json();
    } catch {
      return note("the file could not be read");
    }
    if (request !== latest || dialog.open) return;

    const language = languageForPath(file.path);
    const state = EditorState.create({
      doc: file.text,
      extensions: [
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        lineNumbers(),
        EditorView.lineWrapping,
        drawSelection(),
        language ? [language] : [],
        markdownHighlight,
        previewTheme,
        theme,
        reference.line ? markedLine(reference.line) : [],
      ],
    });
    title.textContent = reference.line ? `${file.path}:${reference.line}` : file.path;
    title.title = title.textContent;
    dialog.showModal();
    shown = new EditorView({ parent: body, state });
    const line = state.doc.line(Math.min(reference.line ?? 1, state.doc.lines));
    shown.dispatch({ effects: EditorView.scrollIntoView(EditorSelection.cursor(line.from), { y: "center" }) });
    if (reference.line && reference.line > state.doc.lines) note(`the file ends at line ${state.doc.lines}`);
    close.focus();
  };

  return { open, isOpen: () => dialog.open };
}

function markedLine(number: number) {
  return EditorView.decorations.compute([], (state) => {
    if (number > state.doc.lines) return Decoration.none;
    return Decoration.set(Decoration.line({ class: "cm-relay-preview-line" }).range(state.doc.line(number).from));
  });
}
