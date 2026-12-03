import { readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as priority from "@axkirillov/relay-contract/priority";
import * as queue from "@axkirillov/relay-contract/queue";
import { read as readRound, type Round } from "@axkirillov/relay-contract/round";
import * as tasks from "@axkirillov/relay-contract/task";
import { createTwoFilesPatch, structuredPatch } from "diff";

import { holdBuild } from "./builds.js";
import { clientOf, detach, reportTo, sessionOf, spoolOf } from "./detach.js";
import { commentReport, earlyCloses } from "./diff.js";
import { documentArgs, fenceFolder, type FenceFolder } from "./fence-folder.js";
import { scratchDir } from "./run.js";
import { serve } from "./server.js";
import * as storage from "./storage.js";
import { attend } from "./window.js";

const agreement = "the user agrees with the agent's proposals";

const usage = `relay [--cwd <directory>] <file.md>
relay --priority [off]
relay --read <round>
relay --plugin-dir
relay --help

Write a Markdown file that stands on its own: say what the reader needs to know
and what you want them to answer or do. Run relay from the task's worktree.
The reader can edit anywhere. If your harness times out commands, launch relay
in the background, wait for it to exit, then read its output.

Writing the document
  Markdown tables, HTML blocks, inline SVG and mermaid fences render in place.
  Put an image on its own line: ![alt](shot.png). Relative image paths start at
  the document's directory; make sure the file exists before opening the window.
  For options, write one task-list item per choice, such as “- [ ] Yes”.
  Ctrl-J ticks or unticks the item. The reply includes the change to [x].
  For detailed examples see relay-html, relay-images and relay-mermaid. For a
  pull request review see relay-pr.

Asking the reader to run a command
  Put one action per shell fence (sh, bash, zsh, shell or console). For example:

    \`\`\`sh
    git status --short
    \`\`\`

  Nothing runs when the document opens. Ctrl-J or :run executes the whole fence
  as one script with stdin closed. Leading “$ ” and “% ” prompts are stripped.
  For commands that need input, Ctrl-Shift-J or :run! opens a live terminal.
  Normal and queued fences run in the launch directory. To use another folder:

    relay --cwd ./backend notes.md

  Both paths resolve from the launch directory: relay still opens ./notes.md
  for the same task, but runs those fences in ./backend. --cwd does not change
  the interactive terminal or --read. An invalid directory is an error.
  Output appears below the fence and comes back in the diff. Running it again
  replaces its previous output. Long output folds; if it spills to a file, the
  block links to ~/.relay/<round>/run-N.log. A failed command ends with [exit N].
  A reader can queue a fence behind another; a failure skips the rest of that
  chain. Accepting does not wait for queued commands to finish.

Reviewing a patch
  A diff fence is editable. A line the reader adds without a diff marker comes
  back below the patch as a file:line comment. Use more backticks around the
  patch than any fence inside it; relay rejects a diff that would close early.

Reading the reply
  0  Sent: stdout contains the unified diff, or a no-changes message if the
     reader sent the document unchanged. Agree also appends this line:
     ${agreement}
  1  Closed without replying: stdout is empty.
  2  Bad usage, unreadable file, invalid --cwd or prematurely closed diff.

Window and other modes
  Documents share one window in arrival order. Closing it dismisses the queue.
  Killing the calling process does not dismiss the window; a later reply is
  still saved in ~/.relay/<round>/.
  --priority [off]  The reader can move their worktree's documents to the front
                    or remove that priority. Agents should not set it.
  --read <round>    For the reader: serve a saved round by name or path, print
                    its URL and wait. No new window, queue entry or round.
  --plugin-dir      Print the agent plugin folder for claude --plugin-dir or
                    pi -e <folder>/pi/index.ts.

  RELAY_NO_OPEN=1   serve the document but do not open a window
  RELAY_DEBUG=1     let the window's own output through to stderr
`;

delete process.env.ELECTRON_RUN_AS_NODE;
holdBuild();

const args = process.argv.slice(2).filter((a) => a !== "--");

if (args.length === 1 && args[0] === "--plugin-dir") {
  process.stdout.write(fileURLToPath(new URL("../../../plugin", import.meta.url)) + "\n");
  process.exit(0);
}

if (args.length <= 2 && args[0] === "--priority") {
  const state = args[1] ?? "on";
  if (state !== "on" && state !== "off") {
    process.stderr.write(`relay: --priority takes "off", or nothing at all\n`);
    process.exit(2);
  }
  const task = tasks.taskOf(process.cwd());
  const was = priority.marked(task);
  try {
    priority.mark(task, state === "on");
  } catch (err) {
    process.stderr.write(`relay: cannot mark ${tasks.name(task)}: ${(err as Error).message}\n`);
    process.exit(2);
  }
  const others = priority.all().filter((t) => t !== task).map(tasks.name);
  process.stdout.write(
    state === "on"
      ? `${tasks.name(task)} is priority — its documents go first in the queue\n`
      : was
        ? `${tasks.name(task)} is no longer priority\n`
        : `${tasks.name(task)} was not priority\n`,
  );
  process.stdout.write(
    others.length
      ? `${state === "on" ? "also" : "still"} priority: ${others.join(", ")}\n`
      : state === "on"
        ? ""
        : "nothing is priority now — the queue is by arrival again\n",
  );
  process.exit(0);
}

if (args.length === 2 && args[0] === "--read") {
  let round: Round;
  try {
    round = readRound(args[1]!);
  } catch (err) {
    process.stderr.write(`relay: ${(err as Error).message}\n`);
    process.exit(2);
  }

  if (round.cwd) process.chdir(round.cwd);

  const past = await serve(round.source, round.sent, round.shown, scratchDir, {
    framed: true,
    readOnly: true,
    runnable: !!round.cwd,
    ran: round.ran,
  });

  process.stdout.write(past.url + "\n");
  await new Promise(() => {});
}

if (args[0] === "--read") {
  process.stderr.write("relay: --read takes one round — the name of a directory in ~/.relay, or the path to one\n");
  process.exit(2);
}

const help = args.includes("-h") || args.includes("--help");
const document = documentArgs(args);
if (help || !document) {
  process.stderr.write(usage);
  process.exit(help ? 0 : 2);
}

let fences: FenceFolder;
try { fences = fenceFolder(document.cwd); }
catch (err) {
  process.stderr.write(`relay: ${(err as Error).message}\n`);
  process.exit(2);
}
const path = resolve(document.file);
let sent: string;
try {
  sent = await readFile(path, "utf8");
} catch (err) {
  process.stderr.write(`relay: cannot read ${path}: ${(err as Error).message}\n`);
  process.exit(2);
}

const broken = earlyCloses(sent);
if (broken.length) {
  for (const { opens, closes } of broken) {
    process.stderr.write(
      `relay: ${path}:${closes} ends the diff that opens on line ${opens} before its hunk is done\n`,
    );
  }
  process.stderr.write(
    "relay: that line is an unchanged fence inside the patch, and markdown closes the diff on it, so the rest shows as plain text.\n" +
      "relay: open the diff with more backticks than any fence inside it, ````diff, and close it with as many.\n",
  );
  process.exit(2);
}

if (!process.env.RELAY_NO_OPEN && !spoolOf()) process.exit(await detach(args));

const spool = spoolOf();
if (spool) reportTo(spool, clientOf());

const task = tasks.taskOf(process.cwd());
tasks.fill();

const prefill = process.env.RELAY_PREFILL ? await readFile(process.env.RELAY_PREFILL, "utf8") : sent;

const store = storage.open(path, sent);
tasks.note(task, store.id);
const turn = process.env.RELAY_NO_OPEN ? null : queue.enter(store.id, path, task, { client: clientOf(), session: sessionOf() });

const relay = await serve(path, sent, prefill, () => store.dir, {
  fences,
  onDraft: store.draft,
  behind: () => turn?.behind() ?? 0,
  framed: !!turn,
});
turn?.serving(relay.url);

process.stderr.write(`relay: waiting for the human — ${relay.url}\n`);
process.stderr.write(
  "relay: this blocks until they answer — if a command timeout can fire first, run relay in the background\n",
);

if (priority.marked(task))
  process.stderr.write("relay: this session is priority — this document goes first in the queue\n");
if (turn?.ahead) process.stderr.write(`relay: queued behind ${turn.ahead} — waiting for the window\n`);

const screen = turn ? attend(turn, relay.url, !!process.env.RELAY_DEBUG) : null;

const accepted = relay.accepted.then(({ doc, agreed }) => ({ edited: doc, agreed }));
const dismissed: Promise<null> = screen ? screen.closed.then(() => null) : new Promise(() => {});

let outcome = await Promise.race([accepted, dismissed]);

if (outcome === null) outcome = await Promise.race([accepted, wait(300).then(() => null)]);

turn?.leave();
screen?.stop();
relay.close();

if (outcome === null) {
  store.abandon(!!screen?.shown());
  process.stderr.write(
    screen?.shown()
      ? "relay: the human closed the window without replying\n"
      : "relay: the human closed the window before this document reached the screen\n",
  );
  process.exitCode = 1;
} else {
  const rel = relative(process.cwd(), path);
  const name = !rel || rel.startsWith("..") ? path : rel;
  const patch = clean(createTwoFilesPatch(name, name, sent, outcome.edited));
  store.finish(outcome.edited, patch);

  const changed = structuredPatch(name, name, sent, outcome.edited).hunks.length > 0;
  process.stdout.write(changed ? patch : "no changes — the human accepted the document as written\n");
  if (changed) process.stdout.write(commentReport(outcome.edited));
  if (outcome.agreed) process.stdout.write(`\n${agreement}\n`);
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function clean(patch: string): string {
  return patch.replace(/^(Index:.*\n)?={10,}\n/, "");
}
