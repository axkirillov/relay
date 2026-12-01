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

Show a markdown document to the human and wait — for as long as it takes — for
their reply. They can edit anywhere in it; their edits are highlighted live
against what you sent. Normal and queued shell fences use the launch directory,
unless --cwd selects another one. This does not move the document, tty or --read.

When they send, the unified diff of their edits is printed to stdout and relay
exits 0. When they agree, the diff is followed by the line "${agreement}".
If they close the window without replying, relay exits 1 and prints nothing.

The window does not belong to the process that asked. relay serves it from a
process of its own, so killing relay, or closing the session that ran it, leaves
the window open; the answer is still saved in ~/.relay/<round> when it comes.

A \`\`\`diff block is shown as a review the human can write in. They edit the patch
where it stands, and any line they write that does not open with a diff marker is
a comment — those come back under the diff, each one located as file:line.
If the patch has a fence in it, open the diff with more backticks than that fence:
relay refuses a diff that an unchanged \`\`\` line would close early, exit 2.

There is one relay window. Documents go through it one at a time, in the order
their relays started, so this one appears once those ahead of it are done —
and closing that window dismisses everything still waiting, this included.

Unless the human has marked a session as the one that matters. \`relay --priority\`,
run in a worktree, puts that worktree's documents in front of every other
session's however long those have been waiting; \`relay --priority off\` takes it
back. It is theirs to set, not an agent's — nothing here changes it.

\`--read\` is not an agent's. It serves a round that already
happened — the name of a directory in ~/.relay, or the path to one — as it looked
the day it arrived, and prints the URL on stdout. Nothing is asked and nothing is
answered: it joins no line, files no round, and waits until it is killed.

\`--plugin-dir\` prints the folder of relay's agent plugin: a Claude Code plugin
(\`claude --plugin-dir <it>\`) and, in its pi/ folder, a pi extension
(\`pi -e <it>/pi/index.ts\`).

Waiting for a human outlasts most command timeouts, and a queued relay waits
longer still. If the harness running this puts a clock on a command, start relay
in the background and read its output when it exits — a timeout that fires while
the window is open costs the human's reply.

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
