import "../design.css";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightSpecialChars,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { getCM, Vim, vim } from "@replit/codemirror-vim";

import { stillRunningNotice } from "../../src/spill";
import { checkboxes, neighbourBox, toggleAtCursor } from "./checkbox";
import { drawDiagrams } from "./diagram";
import { diagramMenu } from "./diagrammenu";
import { diffReview, pickReviewFile, reviewNumber, stepReviewFile } from "./diffview";
import { type Draft, draftKeeper } from "./draft";
import { fenceBackground } from "./fence";
import { contextAction, shortcutHelp } from "./footer";
import { fileAt, fileReference, type FileReference } from "./filelink";
import { codeLanguage } from "./languages";
import { url, urlAt } from "./link";
import { liveDiff, type Stats } from "./livediff";
import { foldOutput, opened, refold } from "./outfold";
import { followRendered, type Images, isRendering, renderBlocks, selectWords, setRendering } from "./render";
import { pasteImages } from "./paste";
import { filePreview } from "./preview";
import { restore } from "./restore";
import { neighbourShellBlock, setSink, shellBlockAt, sink, startOutput } from "./runblock";
import { queueAfter } from "./runqueue";
import { beginRun, type RunPhase, runStatuses, updateRun } from "./runstatus";
import { fence, insertion } from "./take";
import { markdownHighlight, theme } from "./theme";
import { interactiveRuns, ttyExtensions } from "./tty";

const mount = document.getElementById("editor")!;
const statsEl = document.getElementById("stats")!;
const modeEl = document.getElementById("mode")!;
const queueEl = document.getElementById("queue")!;
const noteEl = document.getElementById("note")!;
const overlayEl = document.getElementById("overlay")!;
const choiceEl = document.getElementById("run-choice")!;
const unsavedEl = document.getElementById("unsaved")!;

const reading = document.body.dataset.read !== undefined;
type DocumentBridge = {
  openFile(reference: FileReference): Promise<{ ok: boolean; why?: string }>;
  onTerminalOutput(fn: (text: string) => void): void;
};
const bridged = window as unknown as { relayBridge?: DocumentBridge };
const bridge = bridged.relayBridge;

let view: EditorView;
let sending = false;
const standard = document.body.hasAttribute("data-standard");
let currentMode = standard ? "insert" : "normal";
const help = shortcutHelp(() => view?.focus());
const preview = filePreview(note, () => view?.focus());
const dialogOpen = () => help.isOpen() || preview.isOpen();

function showContext(state: EditorState) {
  const action = contextAction(state, currentMode, reading, !!bridge?.openFile);
  document.getElementById("context-action")!.hidden = standard && action.kind === "normal";
  document.getElementById("context-key")!.textContent = action.key;
  document.getElementById("context-label")!.textContent = action.label;
}

function useContext() {
  const action = contextAction(view.state, currentMode, reading, !!bridge?.openFile);
  view.focus();
  if (action.kind === "run") void runAtCursor();
  else if (action.kind === "tick") toggleAtCursor(view);
  else if (action.kind === "link") void openLink();
  else if (action.kind === "file") void openFileAtCursor();
  else if (action.kind === "preview") previewAtCursor();
  else if (action.kind === "close") window.close();
  else {
    const cm = getCM(view);
    if (cm) Vim.handleKey(cm, action.kind === "edit" ? "i" : "<Esc>", "user");
  }
}

function overlay(mark: string, title: string, note: string, tone: "ok" | "error" = "ok") {
  overlayEl.querySelector(".mark")!.textContent = mark;
  overlayEl.querySelector(".title")!.textContent = title;
  overlayEl.querySelector(".note")!.textContent = note;
  overlayEl.dataset.tone = tone;
  overlayEl.dataset.show = "";
}

function hideOverlay() {
  delete overlayEl.dataset.show;
}

function showMode(mode: string, subMode?: string) {
  currentMode = mode;
  const label = mode === "visual" ? `VISUAL${subMode === "linewise" ? " LINE" : subMode === "blockwise" ? " BLOCK" : ""}` : mode.toUpperCase();
  modeEl.textContent = reading && mode === "normal" ? "READ ONLY" : label;
  modeEl.title = modeEl.textContent;
  modeEl.className = mode === "insert" ? "insert" : mode === "visual" ? "visual" : "";
  showContext(view.state);
}

let noteTimer = 0;
let holding = "";

function note(text: string) {
  noteEl.textContent = text;
  noteEl.title = text;
  window.clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => {
    noteEl.textContent = holding;
    noteEl.title = holding;
  }, 4000);
}

function hold(text: string) {
  holding = text;
  noteEl.textContent = text;
  noteEl.title = text;
  window.clearTimeout(noteTimer);
}

function release() {
  holding = "";
  noteEl.textContent = "";
  noteEl.title = "";
  window.clearTimeout(noteTimer);
}

function showStats(s: Stats) {
  if (!s.added && !s.removed) {
    statsEl.textContent = "unchanged";
    return;
  }
  statsEl.innerHTML =
    `<span class="add">+${s.added}</span> <span class="del">−${s.removed}</span> ` +
    `<span>edit${s.added + s.removed === 1 ? "" : "s"}</span>`;
}

function watchQueue() {
  const read = async () => {
    try {
      const { waiting } = (await fetch("/queue").then((r) => r.json())) as { waiting: number };
      queueEl.textContent = waiting > 0 ? `${waiting} more waiting` : "";
    } catch {
      queueEl.textContent = "";
    }
  };
  void read();
  window.setInterval(() => void read(), 1000);
}

async function accept(agreed = false) {
  if (sending) return;
  sending = true;
  const waiting = [...pending.values()];
  overlay("↑", agreed ? "agreeing" : "sending", "handing your reply to the agent…");
  try {
    await ttys.settle();
    if (waiting.length) {
      const report = await fetch("/run/report").then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      });
      for (const item of waiting) append(item.id, `… queued when this was sent — results will be in ${report}\n`);
    }
    for (const run of active.values()) {
      if (run.log) append(run.id, `${run.wrote ? "\n" : ""}${stillRunningNotice(run.log)}\n`);
    }
    const res = await fetch("/accept", {
      method: "POST",
      headers: { "Content-Type": "application/vnd.relay.accept+json" },
      body: JSON.stringify({ doc: view.state.doc.toString(), waiting, finished: Object.fromEntries(finished), agreed }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const done = agreed ? "agreed" : "sent";
    overlay("✓", done, "the agent has your reply — this window is closing");
    setTimeout(() => {
      overlay("✓", done, "the agent has your reply — you can close this window now");
    }, 3000);
  } catch (err) {
    sending = false;
    overlay("!", "could not send", `${err}. Click to go back and try again.`, "error");
    overlayEl.addEventListener("click", hideOverlay, { once: true });
  }
}

let draft: Draft;
let draftTimer = 0;

function saveDraft(): Promise<boolean> {
  window.clearTimeout(draftTimer);
  return draft.save();
}

async function postDraft(text: string): Promise<void> {
  const res = await fetch("/draft", {
    method: "POST",
    headers: { "Content-Type": "text/markdown" },
    body: text,
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

function showUnsaved(unsaved: boolean) {
  unsavedEl.hidden = !unsaved;
}

function saveSoon() {
  window.clearTimeout(draftTimer);
  draftTimer = window.setTimeout(() => void saveDraft(), 400);
}

async function saveNow() {
  if (await saveDraft()) note("draft saved");
}

type Run = { id: number; controller: AbortController; log: string | null; wrote: boolean };
const active = new Map<number, Run>();
const inFlight = new Map<number, Promise<boolean>>();
const pending = new Map<number, { id: number; command: string; previous: number }>();
const finished = new Map<number, boolean>();
let nextRun = 0;
let tail: Promise<boolean> | null = null;
let tailId: number | null = null;

function showRuns() {
  const counts = [
    active.size ? `${active.size} running` : "",
    pending.size ? `${pending.size} queued` : "",
    ttys.size() ? `${ttys.size()} interactive` : "",
  ].filter(Boolean);
  if (!counts.length) return release();
  const fate = reading ? "closing stops them" : ttys.size() ? "accepting stops the interactive ones" : "accepting does not stop them";
  hold(`${counts.join(" · ")} — ${fate}`);
}

const ttys = interactiveRuns(() => view, () => ++nextRun, note, screenLines, showRuns);

function stopRun(id: number) {
  if (sending) return;
  if (!ttys.stop(id)) active.get(id)?.controller.abort();
}

function latestRun(): number | null {
  const ids = [ttys.latest(), [...active.keys()].at(-1)].filter((id) => id != null);
  return ids.length ? Math.max(...ids) : null;
}

function runInteractive() {
  if (choiceEl.dataset.show !== undefined || dialogOpen() || sending) return;
  ttys.toggle();
}

function chooseRun(command: string): Promise<"queue" | "parallel" | "cancel"> {
  return new Promise((resolve) => {
    choiceEl.dataset.show = "";
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    choiceEl.querySelector("#run-preview")!.textContent = `$ ${command.split("\n")[0]}`;
    const buttons = choiceEl.querySelectorAll<HTMLButtonElement>("button[data-choice]");
    buttons[0]!.focus();
    const finish = (choice: "queue" | "parallel" | "cancel") => {
      delete choiceEl.dataset.show;
      for (const button of buttons) button.removeEventListener("click", click);
      window.removeEventListener("keydown", keydown, true);
      previous?.focus();
      resolve(choice);
    };
    const click = (e: Event) => finish((e.currentTarget as HTMLButtonElement).dataset.choice as "queue" | "parallel" | "cancel");
    const keydown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === "escape") finish("cancel");
      else if (!e.metaKey && !e.ctrlKey && !e.altKey && key === "q") finish("queue");
      else if (!e.metaKey && !e.ctrlKey && !e.altKey && key === "p") finish("parallel");
      else if (["arrowleft", "arrowright", "arrowup", "arrowdown"].includes(key)) {
        buttons[document.activeElement === buttons[0] ? 1 : 0]!.focus();
      } else if (key === "tab") {
        buttons[document.activeElement === buttons[0] ? 1 : 0]!.focus();
      } else if (e.ctrlKey && !e.metaKey && !e.altKey && key === "j") {
        if (document.activeElement instanceof HTMLButtonElement) document.activeElement.click();
      } else if (key === "enter" || key === " ") return;
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    for (const button of buttons) button.addEventListener("click", click);
    window.addEventListener("keydown", keydown, true);
  });
}

async function runAtCursor() {
  if (choiceEl.dataset.show !== undefined || dialogOpen() || sending) return;
  const preview = shellBlockAt(view.state, view.state.selection.main.head);
  if (!preview) return note("no command here — put the cursor in a ```sh block");
  const predecessorId = tail ? tailId : [...inFlight.keys()].at(-1) ?? null;
  const predecessor = predecessorId === null ? null : inFlight.get(predecessorId) ?? null;
  const choice = predecessor ? await chooseRun(preview.command) : "parallel";
  if (choice === "cancel" || sending) return;
  const block = shellBlockAt(view.state, view.state.selection.main.head);
  if (!block) return note("the command block is no longer here");

  const id = ++nextRun;
  const plan = startOutput(view.state, block);
  const continuing = [...view.state.field(sink)].filter(([, at]) => at > plan.from && at < plan.to).map(([id]) => id);
  view.dispatch({
    changes: { from: plan.from, to: plan.to, insert: plan.insert },
    effects: [
      ...[...continuing, id].map((id) => setSink.of({ id, at: plan.at })),
      beginRun.of({ id, from: block.from, to: block.to, command: block.command, phase: "queued", queuedAt: Date.now(), startedAt: null, finishedAt: null }),
    ],
  });

  if (choice === "queue" && predecessorId !== null) {
    pending.set(id, { id, command: block.command, previous: predecessorId });
    showRuns();
  }
  const task = choice === "queue" && predecessor
    ? queueAfter(predecessor.then((success) => success && !sending), () => execute(id, block.command), () => {
        pending.delete(id);
        if (!sending) {
          append(id, "[skipped — previous command failed or was stopped]\n");
          view.dispatch({ effects: updateRun.of({ id, phase: "skipped", at: Date.now() }) });
        }
        view.dispatch({ effects: setSink.of({ id, at: null }) });
        showRuns();
      })
    : execute(id, block.command);
  tail = task;
  tailId = id;
  inFlight.set(id, task);
  void task.then((success) => {
    finished.set(id, success);
    inFlight.delete(id);
    if (tail === task) {
      tail = null;
      tailId = null;
    }
  });
}

async function execute(id: number, command: string): Promise<boolean> {
  pending.delete(id);
  const run: Run = { id, controller: new AbortController(), log: null, wrote: false };
  active.set(id, run);
  let phase: RunPhase = "failed";
  view.dispatch({ effects: updateRun.of({ id, phase: "running", at: Date.now() }) });
  showRuns();
  try {
    const res = await fetch(`/run?lines=${screenLines()}`, {
      method: "POST",
      headers: { "Content-Type": "text/plain", "X-Relay-Client": String(id) },
      body: command,
      signal: run.controller.signal,
    });
    if (!res.ok) {
      append(id, `${(await res.text()).trim() || `relay could not run it: HTTP ${res.status}`}\n`);
      return false;
    }
    if (!res.body) throw new Error(`HTTP ${res.status}`);
    run.log = decodeURIComponent(res.headers.get("X-Relay-Log") ?? "") || null;
    const remoteId = res.headers.get("X-Relay-Run");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let partial = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      partial += decoder.decode(value, { stream: true });
      const cut = partial.lastIndexOf("\n");
      if (cut < 0) continue;
      run.wrote = append(id, partial.slice(0, cut + 1)) || run.wrote;
      partial = partial.slice(cut + 1);
    }
    partial += decoder.decode();
    if (partial) run.wrote = append(id, `${partial}\n`) || run.wrote;
    if (!run.wrote) append(id, "[no output]\n");
    if (!remoteId) return false;
    const status = await fetch(`/run/status?id=${encodeURIComponent(remoteId)}`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<{ status: number | null }>;
    });
    phase = status.status === 0 ? "succeeded" : "failed";
    return status.status === 0;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      phase = "stopped";
      append(id, "[stopped]\n");
    } else append(id, `relay could not run it: ${err}\n`);
    return false;
  } finally {
    active.delete(id);
    showRuns();
    view.dispatch({ effects: [setSink.of({ id, at: null }), updateRun.of({ id, phase, at: Date.now() })] });
  }
}

function screenLines(): number {
  return Math.max(1, Math.floor(window.innerHeight / view.defaultLineHeight));
}

function append(id: number, text: string): boolean {
  const at = view.state.field(sink).get(id);
  if (at === undefined) return false;
  view.dispatch({ changes: { from: at, insert: text } });
  return true;
}

async function openLink() {
  const { state } = view;
  const at = state.selection.main;
  const line = state.doc.lineAt(at.head);
  const found = at.empty
    ? urlAt(line.text, at.head - line.from)
    : urlAt(state.sliceDoc(at.from, at.to), 0);
  if (!found) return note("no link under the cursor");
  if (/^file:/i.test(found)) return note("use gf to edit a local file");
  await open(found);
}

async function openFileAtCursor() {
  const reference = fileAt(view.state);
  if (!reference) return note("no file under the cursor");
  await openFile(reference);
}

function previewAtCursor() {
  const reference = fileAt(view.state);
  if (!reference) return note("no file under the cursor");
  void preview.open(reference);
}

async function openFile(reference: FileReference) {
  if (!bridge?.openFile) return preview.open(reference);
  try {
    const answer = await bridge.openFile(reference);
    if (!answer.ok) note(answer.why ?? "the file could not be opened");
  } catch { note("the file could not be opened"); }
}

async function open(href: string) {
  const reference = fileReference(href, true);
  if (reference) return openFile(reference);
  const link = url(href);
  if (!link) return note(`not a link relay will open — ${href}`);

  try {
    const answer = await fetch("/open", { method: "POST", body: link });
    if (!answer.ok) return note(await answer.text());
  } catch {
    return note("relay is not there any more");
  }
  note(`opened ${link}`);
}

function bindVim(original: string) {
  if (!reading) {
    Vim.defineEx("accept", "acc", () => void accept());
    Vim.defineEx("agree", "agree", () => void accept(true));
    Vim.defineEx("write", "w", () => void saveNow());
    Vim.defineEx("wq", "wq", () => void accept());
    Vim.defineEx("xit", "x", () => void accept());
  }
  Vim.defineEx("quit", "q", () => window.close());
  Vim.defineEx("help", "h", () => help.open());

  Vim.defineEx("restore", "res", (_cm, params) => {
    const cursor = view.state.doc.lineAt(view.state.selection.main.head).number - 1;
    const from = params.selectionLine ?? cursor;
    const to = params.selectionLineEnd ?? from;
    note(restore(view, original, from, to) ? "restored" : "nothing to restore");
  });

  Vim.defineEx("raw", "raw", () => {
    const on = !isRendering(view.state);
    view.dispatch({ effects: setRendering.of(on) });
    note(on ? "rendered" : "source");
  });

  Vim.defineEx("run", "run", (_cm, params) => {
    if (params.argString?.trim() === "!") runInteractive();
    else void runAtCursor();
  });

  const foldBack = () => note(refold(view) ? "folded" : "nothing to fold");
  Vim.defineEx("fold", "fo", foldBack);
  Vim.defineAction("relayFold", foldBack);
  Vim.mapCommand("zc", "action", "relayFold", {}, { context: "normal" });

  if (!reading) {
    Vim.defineAction("relayAccept", () => void accept());
    Vim.mapCommand("ZZ", "action", "relayAccept", {}, { context: "normal" });
  }

  Vim.defineAction("relayOpenLink", () => void openLink());
  Vim.mapCommand("gx", "action", "relayOpenLink", {}, { context: "normal" });
  Vim.mapCommand("gx", "action", "relayOpenLink", {}, { context: "visual" });

  Vim.defineAction("relayNextFile", () => { if (!stepReviewFile(view, 1)) note("no next file"); });
  Vim.defineAction("relayPreviousFile", () => { if (!stepReviewFile(view, -1)) note("no previous file"); });
  Vim.mapCommand("]f", "action", "relayNextFile", {}, { context: "normal" });
  Vim.mapCommand("[f", "action", "relayPreviousFile", {}, { context: "normal" });

  const stepShellBlock = (direction: 1 | -1) => {
    const anchor = neighbourShellBlock(view.state, view.state.selection.main.head, direction);
    if (anchor === null) return note(direction === 1 ? "no next command" : "no previous command");
    view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: "center" }) });
  };
  Vim.defineAction("relayNextCommand", () => stepShellBlock(1));
  Vim.defineAction("relayPreviousCommand", () => stepShellBlock(-1));
  Vim.mapCommand("]r", "action", "relayNextCommand", {}, { context: "normal" });
  Vim.mapCommand("[r", "action", "relayPreviousCommand", {}, { context: "normal" });

  const stepBox = (direction: 1 | -1) => {
    const anchor = neighbourBox(view.state, view.state.selection.main.head, direction);
    if (anchor === null) return note(direction === 1 ? "no next box" : "no previous box");
    view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: "center" }) });
  };
  Vim.defineAction("relayNextBox", () => stepBox(1));
  Vim.defineAction("relayPreviousBox", () => stepBox(-1));
  Vim.mapCommand("]x", "action", "relayNextBox", {}, { context: "normal" });
  Vim.mapCommand("[x", "action", "relayPreviousBox", {}, { context: "normal" });

  Vim.defineAction("relayOpenFile", () => void openFileAtCursor());
  Vim.mapCommand("gf", "action", "relayOpenFile", {}, { context: "normal" });
  Vim.mapCommand("gf", "action", "relayOpenFile", {}, { context: "visual" });

  Vim.defineAction("relayPreviewFile", previewAtCursor);
  Vim.mapCommand("K", "action", "relayPreviewFile", {}, { context: "normal" });
  Vim.mapCommand("K", "action", "relayPreviewFile", {}, { context: "visual" });

  copyToClipboard();
}

function copyToClipboard() {
  const registers = Vim.getRegisterController();
  const push = registers.pushText.bind(registers);

  registers.pushText = (name, operator, text, linewise, blockwise) => {
    push(name, operator, text, linewise, blockwise);
    if (name === "_" || !text) return;
    const copied = linewise && !text.endsWith("\n") ? `${text}\n` : text;
    void navigator.clipboard.writeText(copied).then(
      () => note(took(operator, copied)),
      () => note("the clipboard refused it"),
    );
  };
}

function took(operator: string, text: string): string {
  const verb = operator === "yank" ? "yanked" : "cut";
  const lines = text.replace(/\n$/, "").split("\n").length;
  return lines > 1 ? `${lines} lines ${verb} to the clipboard` : `${verb} to the clipboard`;
}

async function boot() {
  const [original, start, images] = await Promise.all([
    fetch("/doc").then((r) => r.text()),
    fetch("/prefill").then((r) => r.text()),
    fetch("/local").then((r) => (r.ok ? (r.json() as Promise<Images>) : {})),
  ]);
  const diagrams = await drawDiagrams(original);
  if (!standard) bindVim(original);
  const pasted = new Set<string>();

  view = new EditorView({
    parent: mount,
    state: EditorState.create({
      doc: start,
      extensions: [
        standard ? [] : vim(),
        reading ? EditorState.readOnly.of(true) : [],
        history(),
        document.body.hasAttribute("data-unnumbered") ? [] : lineNumbers({ formatNumber: (n, state) => reviewNumber(state, n) ?? String(n) }),
        drawSelection(),
        highlightSpecialChars(),
        EditorView.lineWrapping,
        markdown({ base: markdownLanguage, codeLanguages: codeLanguage }),
        markdownHighlight,
        fenceBackground,
        checkboxes,
        diffReview(),
        theme,
        renderBlocks(original, images, diagrams, pasted),
        pasteImages(images, pasted, note, reading),
        followRendered(open),
        selectWords(),
        foldOutput(),
        sink,
        runStatuses(stopRun),
        ttyExtensions,
        liveDiff(original, showStats),
        EditorView.updateListener.of((u) => {
          if (u.transactions.some(opened)) note("opened — :fold, or zc, puts it back");
          if (u.docChanged && !reading) saveSoon();
          showContext(u.state);
        }),
        keymap.of([...historyKeymap, ...defaultKeymap]),
      ],
    }),
  });

  draft = draftKeeper(start, () => view.state.doc.toString(), postDraft, showUnsaved);
  (window as unknown as { relayText: () => string }).relayText = () => view.state.doc.toString();
  view.focus();
  bridge?.onTerminalOutput((text) => {
    if (reading) return note("this document is read-only");
    const block = fence(text.split("\n"));
    if (!block) return;
    const { from, insert } = insertion(view.state.doc.toString(), view.state.selection.main.head, block);
    view.dispatch({ changes: { from, insert }, selection: { anchor: from + insert.length }, scrollIntoView: true });
    view.focus();
    note("terminal output taken into the document");
  });
  getCM(view)?.on("vim-mode-change", (e: { mode: string; subMode?: string }) =>
    showMode(e.mode, e.subMode),
  );
  showMode(currentMode);
  document.getElementById("context-action")!.addEventListener("mousedown", (event) => event.preventDefault());
  document.getElementById("context-action")!.addEventListener("click", useContext);
  if (!reading) {
    document.getElementById("accept")!.addEventListener("click", () => void accept());
    document.getElementById("agree")?.addEventListener("click", () => void accept(true));
    document.getElementById("retry")!.addEventListener("click", () => void saveNow());
  }
  else document.getElementById("close")!.addEventListener("click", () => window.close());

  window.addEventListener(
    "keydown",
    (e) => {
      if (dialogOpen() || ttys.inside(e.target) || !e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.key.toLowerCase() !== "o") return;
      e.preventDefault();
      e.stopPropagation();
      if (!pickReviewFile(view)) note("no file list here — put the cursor in a diff with 2 or more files");
    },
    true,
  );

  window.addEventListener(
    "keydown",
    (e) => {
      if (reading || dialogOpen() || ttys.inside(e.target) || !e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key !== "s" && !(key === "a" && currentMode !== "insert")) return;
      e.preventDefault();
      e.stopPropagation();
      void accept(key === "a");
    },
    true,
  );

  window.addEventListener(
    "keydown",
    (e) => {
      if (dialogOpen() || !e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();

      if (key === "j" && e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        runInteractive();
        return;
      }
      if (ttys.inside(e.target)) return;
      if (key === "j") {
        e.preventDefault();
        e.stopPropagation();
        if (choiceEl.dataset.show !== undefined) return;
        if (!reading && toggleAtCursor(view)) return;
        if (reading || shellBlockAt(view.state, view.state.selection.main.head)) void runAtCursor();
        else note("nothing here — put the cursor on a - [ ] line or in a ```sh block");
        return;
      }
      const latest = latestRun();
      if (key === "c" && latest !== null) {
        e.preventDefault();
        e.stopPropagation();
        stopRun(latest);
      }
    },
    true,
  );

  diagramMenu(note, () => view.focus());
  if (!document.body.hasAttribute("data-standalone")) watchQueue();

  window.addEventListener("pagehide", () => {
    if (sending || reading) return;
    const text = view.state.doc.toString();
    if (text === draft.saved()) return;
    navigator.sendBeacon("/draft", new Blob([text], { type: "text/markdown" }));
  });
}

void boot();
