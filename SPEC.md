# relay — spec

## What it is

A command that hands a document to a human and blocks until they reply. The
human edits it freely in a vim-modal editor; their edits are highlighted live
against the original, and the agent gets back a **diff**.

The agent must assume the human knows **nothing** about the task except what
relay has shown them.

## Shape

A single command. All TypeScript, two kinds of process:

```
relay <file.md>  ──> stdout: a unified diff
     │                    ▲
     │ a ticket           │ http on loopback — the document, and the reply
     ▼                    │
  the line ──head──> one Electron window
```

The window belongs to no relay. Whichever one finds none up starts it, it shows
whoever is at the head of the line, and it goes once the line runs dry.

**Not an MCP server.** One process per relay, alive for exactly as long as the
human takes, then gone; the window outlives the relay that started it, and the
only thing that outlives the window is a command the human accepted out from
under (below). There is nothing to register, and any agent that
can run a command can use it, as can a person, by hand.

The cost is that an agent must run it as a background command rather than a
foreground one, because harnesses cap how long a foreground command may take
and a human may not answer for an hour. An MCP wrapper around the same core
stays possible if that ever becomes the wrong trade.

## Flow

1. Agent writes a markdown file, runs `relay <path>`.
2. relay copies it to durable storage and takes its place in the line.
3. The window shows it — at once if the line was empty, otherwise when the
   documents ahead of it have been answered.
4. The command blocks — forever, if that is what it takes.
5. The human edits **anywhere**: any line, between words, inside a word. There
   are no protected regions and no comment blocks.
6. Their changes are highlighted live, diffed against the original, so it is
   always obvious which text is theirs and which is the agent's.
7. They accept.
8. The document leaves the screen and relay prints **a unified diff** to stdout.

## Exit

- **0** — accepted. stdout is the diff, or a line saying nothing changed.
- **1** — the window was closed without a reply. stdout is empty.
- **2** — bad usage, or the file could not be read.

## Accepting is unmistakable

The document goes. Either the next one is there in its place or the window is,
and what was on screen is gone either way — that is the confirmation, and there
is nothing to notice and nothing to miss.

Ordering matters here, and an earlier build got it wrong: it printed its result
and exited the instant the reply arrived, killing the HTTP server before the
page's request had been answered. The page saw a dead connection, reported a
network error, and stayed open — on a reply that had in fact been delivered.
relay now answers the page, waits for that answer to be flushed, and only then
leaves the line, prints and exits. Leaving the line last is what hands the
window to the next document rather than to an empty screen.

## Editing is unrestricted

Earlier drafts of this spec made agent text read-only and confined the human to
`<<< USER >>>` blocks, enforced by a CodeMirror transaction filter. **That is
gone.** It was the wrong model: it decided in advance where a remark was allowed
to go. Now every character is editable and the diff records what changed.

A rendered block is the one place a character is not editable *under the mouse*.
The caret arriving still swaps it back for its markup — that rule is what keeps
this a document rather than a preview — but the caret no longer arrives on a
click, which is what made the one gesture that would select the rendered words
open raw HTML instead. The mouse reads and selects; the caret is sent, and what
sends it depends on what the block is. `j` and `k` step into a table, whose
source is the table as text — one line per row, a cell being somewhere a human
might well want to answer. They step over an HTML block, a diagram or an image,
whose source is markup nobody asked to hand-edit. CodeMirror offers no position
inside a replaced range, so stepping in is a filter catching the move that jumped
the block and putting the caret on its first line instead; the block un-renders
under it, and the rest of the walk is ordinary. An addressed jump — `:17` to the
line, or `/pattern` — gets into all of them, which is one more reason the lines
are numbered. Every character is still editable; some of them have to be asked for.

A diagram is a ```` ```mermaid ```` fence, drawn before the document is shown so
nothing moves once it is on screen. One Mermaid cannot draw is not a block: it
stays as code, and a line under its closing fence gives Mermaid's reason with the
line number turned into the document's. Mermaid counts from the first line inside
the fence and after it has dropped front matter, `%%{…}%%` directives and `%%`
comment lines, so the number it gives is replayed through the same four steps to
find the line it meant. That line is worked out afresh on every edit, so it still
names the mistake after lines are added above the fence; it goes when the fence
itself is edited, since Mermaid has not read that text.

Right-clicking a drawn diagram — a Mermaid fence or any inline `<svg>` — opens a
menu the page draws itself, so it is the same in relay's window and in any app
that hosts the page. **[S]ave diagram as PNG…** downloads it, which Electron
turns into the save dialog. The name is `diagram-YYYYMMDD-HHMMSS.png`, the
second it was saved, so two saves never share a name. **[C]opy diagram as PNG**
puts it on the clipboard. The PNG is twice the size on screen, on the page's base colour, so
the window's light text stays readable. `esc` or a click elsewhere closes the
menu; anywhere else, a right-click does what it did before.

`⌘V` with an image on the clipboard — a screenshot, or **Copy Image** from a
browser — saves it in the round's folder as `paste-N.png` and puts
`![](/full/path/paste-N.png)` on a line of its own below the caret's line. The
caret stays where it was, so the image is drawn at once, and the diff carries the
full path for the agent to open. If the clipboard also holds plain text, as a
spreadsheet's cells do, the text is pasted instead. In a round being read, the
footer says the document is read-only.

## Contextual footer and Help

The narrow, centred document layout stays unchanged. The footer is one row: mode,
edit count, the contextual action and status messages on the left; the count of
documents waiting behind this one, Help and Accept on the right. A long message is
cut short with an ellipsis, so messages do not move Accept or change the footer's
height. Keys are drawn as chips. The waiting count is a pill, shown only while
documents wait. Messages are plain text; the accent colour belongs to Accept alone.

The contextual action follows the cursor and the existing key priority: a task
list offers Tick or Untick, a shell fence offers Run, and a link offers Open link
outside insert mode. Otherwise it offers Edit in normal mode or a return to
normal mode. Each action shows its key and can be clicked without losing the
editor selection. The keys themselves are unchanged.

Help, also opened by `:help`, lists Relay's shortcuts in a modal dialog. Focus
stays there until it closes; document run, stop and accept shortcuts do nothing
while it is open. Closing Help returns focus to the editor.

A saved round instead shows Read only and Close, and no edit count. Its Help leaves out editing and
acceptance actions and offers Back to round.

## Running a command

An agent that wants the human to run something should not be sending them to a
terminal. Any fence whose language is a shell — `sh`, `bash`, `zsh`, `shell`,
`console` — is a command the human can run where it stands: `⌃J` with the cursor
in the block, or `:run`. `⌃J` is the same key as a checkbox tick; a box inside a
fence is code, so the two never meet on one line. Nothing new for
an agent to learn, and every document already sent would have been runnable.

**The output goes into the document.** That is the whole design, and it follows
from the diff being the only channel back: the agent asked for the command
because it wants the answer, so the answer has to be somewhere the diff will
carry it. It lands directly under the command as an ordinary fenced block —

````
```sh
pnpm test
```

````output
 ✓ 34 tests passed
````
````

— which means it is text like any other. The live diff paints it as an addition,
`:res` takes it back out, and the human can trim it before accepting.

Four backticks on the output fence, because output containing a ``` fence of its
own would otherwise end the block early.

**Nothing runs on its own.** A command runs when the human presses the key, it
runs the text they can see, and running the same block twice replaces that
block's old output instead of stacking a second copy under it.

**Run and capture, not a terminal.** stdin is closed, so a command that asks a
question is answered with end-of-file rather than hanging on a prompt nobody can
see. It runs in the relay's own cwd — the directory the agent asked from. stdout
and stderr are merged, because that is the order they happened in. A non-zero
exit adds `[exit 3]`; `⌃C` stops the most recently started run and adds `[stopped]`.
Running another fence while a run is active asks whether to Queue or Parallel.
Queued commands keep the text they had when queued, start in order after their
predecessor succeeds, and are skipped together if one fails or is stopped.
Parallel runs in different fences have independent output blocks. Overlapping
runs of the same fence share its replacement output block; each retains its own
status and Stop action. The chooser offers `[Q]ueue` and
`[P]arallel`; Q/P select directly, arrows move focus, Enter confirms, and Esc
cancels.

**A live terminal when the command needs one.** `⌃⇧J`, or `:run!`, runs the
fence in a real pseudo-terminal drawn under it: 24 rows, as wide as the text
column, with the keyboard inside it. Every key goes to the command except `⌃⇧J`,
which gives the keys back to the document; `⌃⇧J` in that fence again, or a
click, goes back in. When the command ends, the terminal turns into the same
```` ````output ```` block a `⌃J` run makes: the scrollback and last screen as
plain text, colours gone, blank lines at either end dropped, `[exit 3]` on a
failure, and the same fold and spill to a file. Interactive runs are always
parallel and never go through the Queue/Parallel chooser. Its badge and Stop
button work as for any run, and `⌃C` outside the terminal stops the latest
run of either kind; inside it, `⌃C` is the command's. Accepting stops a live
terminal with `SIGHUP`, keeps what was on its screen, and adds
`[stopped at accept]`.

**The state stays beside the command.** A badge below each run block shows its
run number and Queued, Running, Succeeded, Failed, Stopped or Skipped. Queued
badges show waiting time; running badges show execution time, frozen when the
run finishes. A running badge has a Stop button targeting that run, even while
other commands run in parallel. `⌃C` continues to stop the latest active run.
Stopping a predecessor still skips its queued chain; stopping a parallel run
does not stop other active runs.

Badges move with edits above and inside their shell fence. A changed command
is labelled "command edited", and the tooltip keeps the snapshot that was
started or queued. A rerun removes older completed badges on that block, but
keeps badges for overlapping active runs. Removing the fence removes its
badges, not the process; `⌃C` can still stop the latest active run.

These labels, times and buttons are view state, never document text. They do
not add edits or appear in the accepted diff, and reopening a round does not
recreate them. Output, failure notices and acceptance handoff paths remain
ordinary document text with the same behaviour as before.

Long output is **folded, not truncated**: past twenty lines the head is replaced
by a notice the human can click, while every line stays in the document. The
agent gets all of it; the fold only decides how much the human scrolls past.
`:raw` shows the lot, and `:fold` — or `zc` — puts an opened one back.

Output too long to belong in a document at all **goes to a file instead**, and
too long means **taller than the window**. The page measures how many lines of
document its window can show at once and sends that with the run; past it — or
past 64 KB, since one line of minified javascript would flood the document
without reaching a screenful of anything — the run writes to
`~/.relay/<round>/run-N.log`, and the document keeps that screenful, a pointer
naming the file, and the last twenty lines. The start says what the command set
out to do and the end says how it turned out, which between them is usually the
whole answer; the file has every line for when it is not. A flat hundred was a
number picked out of the air, and on a window that shows forty it meant scrolling
past sixty lines to find out the answer had been written to a file all along. It
is the window that is measured and not the editor's share of it, so a terminal
under the document does not change where a run's output is kept. The pointer is
written the moment the spill starts rather than at the end, so a `⌃C` cannot leave
a cut-off block with no file named. The fold hides that pointer along with the
rest of the head, so the notice standing in its place names the file too — the one
output the document did not keep whole is never the one with nothing on screen
saying where the rest of it went. Output that would never end is capped at 8 MB
— a bound on the disk, not the document — and the command is stopped there and
told so.

Each run streams its output in its own response. The response header identifies
the run, and a status request after the stream ends gives its exit code so queued
runs can start only after success. Hanging up a stream is the human's ⌃C, and
closing the window kills whatever is still going.

**Accepting does not.** A command that takes longer than the human is willing to
sit there should not have to be killed for them to answer, so accepting with one
still running lets go of it rather than stopping it: relay prints their diff and
exits, and the command carries on. Queued commands continue in a detached runner
after Accept; each pending block names `queue-report.json`, which records the
commands' waiting, running, succeeded, failed or skipped states and the output
file for every command that ran. Closing without accepting instead cancels the
queue and returns no diff. The block it was filling ends with the line

```
… still running when this was sent — its output is in ~/.relay/<round>/run-2.log
```

so the agent that asked for the command knows the answer it got is a partial one
and knows where the rest of it is going. That file is the whole output, from the
first line, not just what came after the accept.

Which is why the output goes to a file **from the moment the command spawns**,
and the document is written from that file rather than from a pipe. A pipe has
relay on the other end of it, and a command left running when relay exits would
die of `SIGPIPE` a moment later; a running child's descriptors cannot be
reassigned after the fact, so the file has to have been where the output was
going all along. A run that ends in the window without outgrowing the document
takes its file away again on the way out — an ordinary short run still leaves
nothing behind. A spilled one and a let-go-of one keep theirs.

This is the one thing relay leaves behind, and it is the exception that says what
the rule was: everything else still dies with the window.

## Reviewing a diff

An agent that wants a patch read should not be sending the human to a review
tool. Any fence whose language is `diff` or `patch` is a review where it stands:
a wash the full width of each line by what the line is, the file strip and `@@`
headers set apart as structure, and the file's own line numbers in the gutter —
`refresh.ts:1004`, not "the 41st line of what you sent me". Nothing new for an
agent to learn, and every diff already pasted into a document would have been
reviewable.

**A patch is shown as the code it patches.** A diff mode paints two colours and a
marker column, which is not what a reviewer reads: they read the file. So the
markers come off, what is left is parsed in the language of the file the hunk is
from, and the colours land on the real characters — the same TypeScript, or PHP,
that the same lines would be anywhere else in the document. Added and removed are
said by the wash under the line and by nothing else, and the `+`/`-` stay in the
text but are dimmed to the colour of the gutter numbers.

**Which means the file strip is worth writing.** The `--- a/path` and `+++ b/path`
pair is what names the language, per file, and it is the same pair the comments
come back through — without it a comment reads `why 30s` with no file in front of
it. Both halves out of two lines an agent already has. For a fragment quoted with
no headers at all, the fence's own second word answers instead — ` ```diff php ` —
and where a file's extension is one this editor has no language for, its hunks are
left unpainted rather than painted as something else.

**The view is paint, and the text underneath is untouched.** Everything else this
window renders — tables, HTML, diagrams, images, folded output — swaps the source
for a widget, which is exactly why none of them can be edited where they stand. A
diff must not work that way, because the point of showing one is that the human
writes into it. So nothing is replaced: the lines stay the characters the agent
sent and only their colour is added.
Live-editability is not built, it is what is left by not replacing anything, and
vim motions, the live diff and `:res` all keep working inside a patch because as
far as they are concerned nothing happened.

**The first character of the line says what the human's typing is.** A unified
diff line opens with `+`, `-` or a space — that is the diff's own rule, not one
relay invents — so a line that opens with none of them is not part of the patch,
and there is only one thing it can be:

| What the human types | What it is |
| --- | --- |
| Text changed inside a line still starting with `+`, `-` or a space | An edit to that line of the patch |
| A new line starting with `+` | Code they want added |
| A line starting with anything else | A comment |

Press `o` and type: the line starts at column 0 with no marker, so it is a
comment, and it is painted yellow as it is written. Nothing to learn and nothing
to switch on. The cost is a comment written as a bullet — `- why no timeout
here?` — which opens with a marker and so comes out red as a deletion; the human
watches that happen an inch from the cursor rather than finding out later, which
is the trade against making every comment carry a sigil.

**relay does not keep the block a patch that would still apply.** A comment line
is precisely what breaks that, and the human's edits are read by the agent rather
than applied by relay.

## Return value

A unified diff — and, where the human left comments in a `diff` block, a list
saying where each one is.

```diff
@@ -3,4 +3,4 @@
 The refresh job hits the 100k cap every run.
-Raise the cap to 250k.
+Fix the query instead — raising it just moves the wall.
```

The agent wrote the original, so it knows what was there; and the original is on
disk if it needs to re-read it.

The comments come back through a second part of the answer because the diff
cannot tell them apart from the human's edits — both arrive as added lines, and
telling them apart is the whole point of the marker column. So they are named
where they belong, counted from the `@@` header they sit under:

```
# comments left in the diff
src/refresh.ts:1004  why 30s and not the poll interval
```

Exact rather than guessed at: a comment is a line the patch has no room for, and
the headers above it say which file and which line it is against.

## Questions are prose

No schema. The agent asks in ordinary text; the human answers by editing. They
are never boxed into options the agent thought of.

**A widget only writes text.** A question with options is a markdown task list,
which GitHub draws the same way and agents already write. Each `[ ]` or `[x]` is
drawn as a box, and `⌃J` with the cursor on its line swaps the one character
between the brackets. That swap is the whole answer: the diff carries
`-- [ ] yes` / `+- [x] yes`, which cannot be misread, and nothing else about the
document changes, so words written beside the list come back too. There is no
radio button, because `( )` is not markdown and "pick one" is the agent's to say
in the question. The agent ticks the choice it recommends before sending, so a
document sent back unchanged accepts that choice. Clicking the box itself still does not tick it; the contextual
footer's Tick or Untick button is the explicit mouse action for the cursor's
line. A box inside a code fence is code, not a box.
The caret between the brackets shows them as text, so they can still be edited
by hand. `]x` and `[x` put the caret there, in the next or previous box, ticked
or not, as `]r` does for shell fences; past the last box they say so and stay.

## What the session is about is no longer relay's

**Retired, and the whole section is history.** The card is gone and so is `--about`:
it moved out of relay. Nothing here is a flag of relay's any more, and relay says
nothing about it on stderr: a document the human edits and hands back cannot also be
the thing relay nags about. What survives is the ledger, below. The rest of this section says what was true until then.

Every document used to open with what the task is and where it has got to — the
agent's own overview and to-do list, which relay read out of the task's `plan.md`
and stapled above the text. That card moved out of relay.

It answers one question — *what is this session about* — and the file behind it holds
that answer and nothing else. The card was briefly the plan file with its checkboxes
subtracted, and a card built out of what is left over from a document answering a
different question carries whatever else that document held: in practice progress,
in a card that exists precisely not to answer how far along the work is. So the flag
is `--about`, the file is prose, and there is nothing to subtract.

The argument for moving it out of the document was never layout. It was that a
section rendered *into* the document is markdown in the text the human is editing —
it is in the baseline, it has to be cut back out of a document sent twice, and it
can only ever be seen while a question happens to be up. A window that outlives its
documents could hold it beside one instead, and take it away without the document
reflowing; that is no longer relay's.

What relay kept is the part only relay can do:

- **`relay --about` prints the file.** It is `~/.task/about/<worktree>-<hash>.md` —
  flat rather than buried in relay's round ledger.
- **The ledger stays here.** A round is filed by the relay that opens it, and
  which round of a task a document is — and whether the answer has kept up with them
  — is that listing and nothing else. Nothing is copied.
- **The agent is still told on stderr.** That line is the only thing that reaches
  an agent whose own file has gone stale, and the human should not have to be the
  one who points it out.

Gone with the section: the forty-line cap, the `---` rule under it, the strip that
cut an old copy out of a document being sent twice, and the file's place in the
baseline. A reply is the document the agent wrote and nothing else again.

### An answer that stopped being true

An answer is worth something only while it is true, so the agent is told to update
it before every relay — and whether it did is not a matter of opinion. A round went
up and the file was not touched. The card says so in its footer, and relay says the
same thing to the agent on its way out:

```
written Aug 17 18:22 · not touched since before the 5th round
```

It is the file's mtime against the times the rounds went up: a round's directory is
named for when it opened, so this costs the same listing that counts the rounds and
not one file read more.

- **The round it names is the first one it missed** — where the answer stopped
  keeping up. Hours would leave the human to work out for themselves how many
  questions they have answered off something that was already out of date.
- **A tie is not stale.** An answer written in the same second a round went up was
  written for that round as far as anything here can tell, and a borderline case
  should not accuse.
- **The agent is told as well**, on the stderr line that says where the file is.
  The human should not have to be the one who points it out, because by the time
  they can they have already read something that was not true.

### A task is the worktree

relay does not know what a task is; that word is the human's.
What it has is the directory it was run from, and the one thing about that
directory that tracks a piece of work: the worktree it sits in — which is how the
human names a task too, the branch and the tmux session and the directory all
carrying the one name. The walk up stops at the first `.git`, a worktree's file
as readily as a clone's directory. With none above at all, an agent relaying from
`/tmp`, the directory itself is the task; that groups nothing, which is the right
failure — one session's own answer beats one answer shared out between four
unrelated agents.

Such a task has no name, and the heading says so by saying nothing:

```
## The task
```

What it would be called is the directory it ran in, which for an agent's scratchpad
is a session's UUID. The heading is there to tell the human which piece of work a
document belongs to and a UUID does not, so the more truthful of the two is to leave
it off. The answer under it is unchanged — it really is that session's — and the
path at the end is still the real directory, so the UUID is in the document once,
in something you can open, rather than across the top of it. Whether there is a
checkout is asked of the disk at the time the section is written, which is right
because the only task ever rendered is the one the relay is in; a worktree torn down
months ago keeps its name, because nothing renders its heading.

Which rounds are one task is the one thing a round's own directory cannot say, and
working it out afterwards means reading every `meta.json` under `~/.relay`: on a
few hundred rounds that is half a second, in front of every document, spent on a
question the relay could have answered for free while it had the answer. So each
relay leaves its own name in its task's directory as a symlink to itself:

```
~/.relay/tasks/relay-task-timeline-e01e2c/
  task                          # the worktree this stands for, in full
  20260818-093042-question ->  ~/.relay/20260818-093042-question
```

Nothing said under a document is copied in there, so there is no second copy of
anything to go stale — and the task is then a directory, walkable, which is what
lets one path hold the rounds and everything each round kept. The answer is
`~/.task/about/relay-task-timeline-e01e2c.md`, named for this same directory. The name is what the human calls the task, and six
characters of the full path's hash, because two checkouts really can end in the
same two segments and quietly pouring two tasks into one directory is the one
failure this cannot have.

What is read back out of it is the count of a task's rounds and the times they
went up — which document this is, and whether the answer has kept up with them.
Both come out of the listing alone: the time is in the name each round already
carries, so a task a hundred rounds deep costs one `readdir` and no file reads at
all.

### What came before the ledger

A ledger written a round at a time is empty on the day it ships, and every task
already under way has its whole history outside it. That is not a small edge: it
was nine hundred rounds across a hundred tasks here, several of them dozens of
answered questions deep. The feature would land and tell the human, on the
hundredth question of a task they had been at for two days, that this was its
first round — and call the answer they were reading current on the strength of a
history it claimed had never happened.

They are not lost. A round records the directory it was relayed from, so the task
it belonged to is `taskOf` of that — the same answer the relay would have written
down at the time, worked out afterwards from what it kept. So the ledger is filled
in from every round in `~/.relay`, once, and `~/.relay/tasks.filled` says it has
been.

The half second that argues against reading every `meta.json` is an argument about
doing it *in front of every document*, which is what the ledger exists to avoid.
Once is a different quantity: half a second, on one relay, in the life of an
install — and the walk to each worktree root and the write of each task's own
directory are done once per task rather than once per round, which is the
difference between that and two seconds.

- **Once for the ledger, not once per task.** The marker is the ledger's.
  Otherwise every genuinely new task pays for a scan that can only tell it what it
  already knows.
- **A marker, not the directory merely existing.** By the time this first runs the
  directory may already hold the few rounds noted since the feature landed. Filing
  those again is a no-op; losing the hundreds behind them would not be.
- **Interruptible.** Every entry is a symlink that either exists or does not, so a
  filling-in that died halfway is simply done again.
- **A round that says nothing is left out.** The oldest rounds predate `cwd` being
  recorded at all. There is nothing that says which task they were, and a guess
  would be worse than the omission.

A relay run from a directory with no checkout above it — an agent in its own
scratchpad — is still its own task, filled in exactly where a relay would have
filed it at the time. A ledger that disagreed with the live path about what a task
is would be worse than one holding a few sessions.

## A task the human starts is not relay's

relay once had this: **`⌘N`** or **`:new`** put up a document nobody sent, and
accepting it ran `~/.relay/task` with what the human had written. The line grew
ranks to carry it — a task jumped to the front, and the window stopped quitting
when the line ran dry so that the key always had somewhere to be pressed — and
`relay new` became a second way to start the command.

It moved out of relay, and every part of it is out of here: the key, the ex
command, `relay new`, the hook, the ranks, and the blank the window used to put
up. The reason is the same one that kept repos and worktrees out of the hook:
relay is a document and the CLI around it — one document, one human, one answer
on stdout — and a gesture that *starts* work is a property of the window that
holds the documents, not of the document.

What that reversed here:

- **The line is FIFO again**, with no ranks on the ticket. Four agents that
  asked in an order are answered in it, and nothing jumps.
- **The window is not permanent again.** It comes with the first document and
  goes when the line runs dry, which is what *"the window is not permanent"*
  said in the first place.
- **relay runs no command of the human's.** It prints a diff to the agent that
  asked, and that is the whole of what it does with an answer.

### Half-written text survives being set aside

A document that loses the screen keeps what was typed in it and opens on it
again when it comes back. It is saved on the relay's side of the wire, because
the page is destroyed when the window loads another document or reloads, and
their words would go with it.

The save is best-effort by nature — what a browser will still send from a page
that is already going is a beacon, not a promise — so there is also a save while
they type, after a pause rather than on every keystroke. Between the two, the
most a lost save costs is the typing of the last moment rather than the
paragraph.

## The terminal is not relay's

A run block answers what the agent thought to ask. It cannot answer what the
human thinks of next — the command that was nearly right, the one that needs a
question answered, the `git rebase -i`. relay used to keep a shell pane for those,
on a pty in the CLI process, with a second pty for a `gf` into their own neovim.
Both are gone. The shell moved out of relay and is no longer relay's.

relay's part is the road back. **A pty's scrollback is not document text, and
the diff is relay's only channel back**, so a selection, or a command and its output,
can reach the page through `relayBridge.onTerminalOutput`, an optional
object on the window. The page puts it at the caret as a
`console` fence, where the diff will carry it, and a read-only document refuses
it with a line in the footer. A page without a `relayBridge` has no bridge and
listens for nothing.

## `gx` opens the link, wherever they open links

A URL in a relay document was dead text. The address a paragraph is *about* — the
ticket, the build, the page being asked about — had to be read off the screen and
retyped into a browser by hand. `gx` is vim's own key for it and does what vim's
does: hands the link under the cursor to whatever this machine opens links with.

**The CLI opens it, not the window.** The page is sandboxed and the window has no
handler for opening one either, so a link goes out over the loopback bridge the
page already talks to. `open` on a Mac, `xdg-open` elsewhere — the machine's own
default rather than a browser named here — spawned with the address as one
argument. Nothing puts it near a shell: an address is data, and a `$(…)` in a
query string is a character of it and not a command.

**Four schemes, named rather than filtered.** `https`, `http`, `file` and
`mailto`, plus the bare `www.` a browser's address bar would take, which leaves
as https. An allow-list, because `javascript:` and `data:text/html` are what must
never reach a machine's opener and naming what is wanted is the only way to be
sure of that. The rule is in the page and again in the CLI: what arrives over the
wire is not the page's word for anything.

Nothing of this happens in the window — the browser is somewhere else entirely —
so the footer is the whole of the feedback, and it waits until the opener has
taken the link before it says it went. An opener that refuses says so there.

**The footer shows Open link and `gx` when a link is at the cursor**, unless a
checkbox or shell command has priority. The key is always listed in Help. A URL
was not dead text for want of a way to open it — nobody had been told there was
one — so a `gx` that only the spec knows about is the same silence in a new coat.

### What counts as a link

The link under the cursor, or the next one
along the line, with the wrapping the document put around it left behind — an
autolink's `<>`, a markdown link's parentheses, backticks, a table cell, the
sentence's full stop, the `**` of emphasis. Where an address ends is its own
business, so a bracket it opened itself stays: `.../Fold_(higher-order_function)`
comes out whole, while the `)` that closes `[fold](…)` does not. In visual mode
the link is looked for *inside* the selection rather than demanded of it — what a
hand selects around an address is as likely to be the sentence it sat in.

**`gx` alone.** `gX` is not a key any hand has learnt, and inventing one is not
the same thing.

**No link, nothing opened**: a line in the footer and no more.

## `K` shows the file

`src/main.ts:42` in a sentence asks the reader to trust the agent's account of line 42.
`K`, vim's key for looking up the word under the cursor, shows the file itself over the
document. `gf` edits where a host can; where none can, it previews too. The page is
sandboxed, so the CLI reads the file, only when asked, and only a regular text file of
at most 2 MB. The preview never enters the document, so it cannot reach the diff.

The footer offers `K` on a path only when the window cannot edit files, because there
`gf` is the better action and the footer shows one.

## Window

- Full display height, roughly 60% of display width, centred.
- Narrow margins — the text column should not be squeezed.
- The title sits to the right of the traffic-light buttons, never under them.

## Always one window

There is one human and one screen, so there is one window — not one at a time,
one. Every document goes through it, oldest first. A relay started while another
is up does not barge in and does not open a second window; it waits, and its
document appears in the window already there the moment the one ahead of it is
answered.

An earlier build gave each relay its own window and let them queue. That is what
this replaces, and the reason is what the human said: *"when I press alt-tab I
see too many active relay windows and I don't know which one is on top of the
stack — which one needs to be reviewed first."* Four relays should be four
documents in a row, not four windows to sort through. There is no ordering
problem left to have: what is on the screen is what to read.

The window appears with the first document and goes once the last one has been
answered.

### The line

With no daemon to hold a queue, the queue is a directory. Each relay writes a
ticket named for its arrival, `~/.relay/queue/<ms>-<pid>.json`, holding the URL
its document is served at. The head live ticket is the one on screen; everyone
polls. There is no lock to go stale, and a relay that dies is swept from the
line by whoever notices — its PID no longer answers, or its ticket has stopped
being touched (which is how a PID recycled onto an unrelated process is told
from a relay).

Arrival is the ordering, and exactly one thing outranks it: the session the human
has marked. A ticket says which session it came from — `task`, the worktree the
relay was run in — and whether that session is marked is read off the ledger as
the line is read, by relay.

A ticket also carries `session`, from `RELAY_SESSION`, when whatever started the
agent set it. The worktree cannot always name the sender: an agent may run relay
from its task folder or `/tmp`, and a relay from a VM reaches the Mac with no
process parent in the session. The session id can, and a window that shows the
queue reads it to show whose document is on screen. relay does not interpret it.

The line is per-human, not per-repo: relays from four worktrees share it. No
timeout, no cap. `RELAY_NO_OPEN=1` skips the line, having no window to contend
for. The HTTP server comes up immediately either way, so a queued relay is
serving its document and printing its URL while it waits.

### The session that goes first

Four agents can be waiting at once, and treating them all the same is only right
while they are all worth the same. They are not: one of the four is the work the
human is actually doing, and oldest-first makes them clear three skims to reach
it. **A marked session's documents go in front of every other session's** —
however long those have been waiting.

The gesture is the human's. relay owns the state and the ordering,
not the gesture — `relay --priority` in a worktree, and `relay --priority off`,
are the same mark set from a terminal, which is what makes it testable and what a
machine without the window still has.

Not an agent's gesture either way. An agent given the flag would use it on every
document it sends, which is the same as nobody having it; nothing relay does on
its own changes a mark.

**A session is the worktree.** That is what the human means by the word — one
worktree, one branch, one tmux session, one agent, all carrying the one name —
and it is what relay already keys the answer and the round ledger on. The agent's
own session id would have been the narrower answer and the wrong one: it changes
when they restart the agent, and the mark would go with it, on the session they
most likely restarted *because* it was the one that mattered.

The mark is a file, `~/.relay/tasks/<task>-<hash>/priority`, present or absent.
It sits in the directory that is already the task, beside the rounds it reorders,
named the way the human names it and removable by hand. relay writes it from the flag, and
nothing has to be told that it changed.

**It is read as the line is read, not stamped on a ticket.** The human marks a
session while looking at a row that is *already waiting on them* — that is the
moment the gesture is for, and a rank fixed at arrival would have moved the next
document instead of the one they can see. So the ticket says only which session
it is, and the sort answers *is that session marked* on every read: a mark takes
the screen at once, and letting it go hands the screen back to whoever arrival
says should have it. The cost is a `stat` per ticket per poll.

Arrival still decides everything within a rank, the marked session's own
documents included. A session asking twice is asking two questions in an order,
and the second is often about the answer to the first; jumping the line is the
mark's whole effect, and reversing that session's own two documents would be a
second effect nobody asked for.

Nothing expires. The mark is a standing answer to *which session matters*, not
something a document spends — so `--priority` prints every marked session back,
however it was called. A mark left on from yesterday would otherwise reorder
everything today from a session the human is not looking at.

### How much is left

The footer says how many documents are still in line behind the one on screen —
`3 more waiting`, on the contextual row, in the footer's own colour rather than
the accent, which is for things that have just happened. It answers the question
the human has while they are reading: *is this the last one, or am I ten deep?*
So it counts what is behind this document rather than how long the line is, and
it is not a position — `1 of 4` would be a lie by the time they read it, since
the line grows and shrinks while they read.

It is live. The line grows and shrinks while they read: an agent finishing a run
queues a document behind them, a relay that was given up on leaves. So the number
is asked for again every second rather than being the one that was true when this
relay joined. It is also the only place on screen that says what closing the
window would cost — a close dismisses every relay in line, not only the document
being read, and until now their number was nowhere.

The page cannot read the queue directory. It is sandboxed, and the only thing it
can talk to is its own relay — but its own relay is by definition the one at the
head of the line, so it is the process that knows. The page asks it over `GET
/queue`, once a second. A poll rather than a stream: the whole queue is polled
already, by every relay four times a second and by the window eight, and one
small integer is not worth being the one thing in relay that pushes. A read that
fails leaves the count silent rather than showing the last number it knew.

Silent is also what nothing waiting looks like. A permanent `0 waiting` would be
a fact the footer states forever to say nothing at all.

The agent's own `relay: queued behind 3` on stderr stays exactly as it is. It is
a different number for a different reader — where that relay stood when it
joined, which is what an agent deciding whether to wait wants to know — and
making the two agree would mean making one of them wrong.

### Nobody owns the window

The window follows the line rather than being handed a document. It reads the
line eight times a second, loads whatever is at the head, and surfaces itself
every time that changes — a document arriving in a window already open is the
one thing this feature exists to make obvious.

An empty line is given a grace of half a second before the window quits, because
a relay whose ticket lands just as the last one is answered should find the
window still here rather than watch it go and come back.

Whichever relay is at the head starts a window if none is up; `~/.relay/window.json`
is the window saying it is here, kept fresh by a heartbeat, and the head relay
keeps looking, so a window that dies violently is simply replaced. Electron's
single-instance lock is the backstop under all of that, not the design.

This also fixes something the old design could not. A window used to be spawned
and killed by one relay, so a relay that was itself killed — a harness timeout,
a session ending — never ran the kill, and left a window on the screen with
nobody to answer it. Now the window quits when the line runs dry, and a killed
relay's ticket goes stale within seconds.

### Closing dismisses everything

Closing the window dismisses every relay in line, not only the document on
screen. It is the human saying *get these off my screen*, and a queued document
opening in its place would be the opposite of that. The relay that was being
read exits 1 saying the window was closed on it; the ones still waiting exit 1
saying they never reached the screen.

The close is durable, not observed. The window writes `~/.relay/closed` on its
way out — the time, and the URL of what it was showing — before it takes down
`window.json`. A relay is dismissed by a close later than its own arrival, so an
old tombstone can never touch a new relay and nothing needs clearing. This
matters because a document can arrive and be closed on between two of a relay's
polls: watching for the window to disappear misses that, and the relay that
misses it is the one that starts a window the human has just shut. The URL is
there for the same reason — the window is the only one who knows whose document
was on screen when it went, so it says so rather than leaving each relay to
guess from what it happened to see.

A window that dies without writing a tombstone — `kill -9`, a crash — is not a
close. Nobody is dismissed, and the head relay puts a new window up.

## Storage

```
~/.relay/<timestamp>-<slug>/
  meta.json       # id, source path, opened/accepted/drafted times, cwd
  sent.md         # exactly what the agent showed
  accepted.md     # what the human accepted
  draft.md        # what they had typed when the document left the screen
  diff.patch      # the patch the agent was told, and only the patch

~/.relay/tasks/<task>-<hash>/  # which rounds are one task: a symlink each
~/.relay/queue/   # a ticket per relay waiting for the screen
~/.relay/window.json  # the window, while it is up: pid, and a heartbeat
~/.relay/closed   # the last close: when, and what was on screen
~/.relay/window/  # Electron's userData, including its single-instance lock
```

Comments left in a diff are not stored beside it: they are lines of
`accepted.md`, and reading them back out of it later is the same parse that put
them in the answer.

The timestamp counts seconds, and two relays on one document can start inside
one — an agent relaying twice in a row, or two of them at once. So the directory
is claimed rather than assumed: `mkdir` without `recursive`, which refuses an
existing name and refuses it atomically, and the loser of a tie takes `-2`. The
stakes are higher than a clash of names — a shared directory means one round's
`sent.md` lands on the other's, and that is the one copy of what the first agent
was diffed against.

`RELAY_QUEUE_DIR` moves all of it, the window included — the one handle a test
needs to put a whole relay somewhere private, rather than each path being
overridable on its own.

### Reading one back

```
relay --read <round>   ──> stdout: the URL it is serving on
```

The other half of the store: the same directory, read. A round is what it was on
the day, and a second reading of it is not a second answer.

`<round>` is a directory name in `~/.relay` — the id, which is what the store and
the ledger are keyed on — or the path to one, which is what a human has in their
hand when they try this by typing. It serves that round's document on loopback and
prints the URL on the first line of stdout. Nothing else: no window, no place in the
line, no round of its own filed, nothing counted against the task. It waits until it
is killed.

This is not an agent's. It is meant to be spawned by something that shows what it serves, and SIGTERMed
when that is closed.

What it serves is the round as it looked the day it arrived: the document is what
they accepted, diffed against what the agent sent, so their own lines are lit
against the agent's exactly as they were while they were typing them — and a round
they never answered shows the question, with nothing lit. Rendered markdown, `gx`,
`:raw`, and vim, so a line can be yanked out of it.

Read-only means the human's keys still arrive and their edits do not land:
`EditorState.readOnly`, which vim itself checks before it changes anything, and not
`EditorView.editable`, which would take contenteditable off the content and with it
every key vim gets — visual mode among them, which is how a line is copied out of a
round. The footer says the same thing by leaving the accept keys and the button off
it, and `/accept` and `/draft` refuse as well: a page is a page, and the gate on a
thing that must not happen belongs on the server too.

A command in it still runs, in the tree the round came from — the read chdirs there
before serving, which is where the run blocks look.
A round whose worktree has been torn down since has nowhere to run anything, and the
block says which tree is missing rather than running it somewhere else.

**A read writes nothing into the round's directory.** What is on disk there is what
the human accepted that day, `run-N.log` and all, and a command run out of a past
document is not part of that record. It very nearly was: the run numbering starts at
1 in every process, so the first `⌃J` in a read opened the round's own `run-1.log`
`"w"` and wrote over it — or unlinked it, when the output turned out short enough to
stay in the document. That file is the one the document being read points at, by
name, in the notice a long run left in it the day it went up; 59 of the 2,728 rounds
on the machine this was written on carry one.

So a read's output goes to a directory of the process's own, `mkdtemp`ed under the
system's temporary directory the first time a command is run and taken away when the
process ends — on a SIGTERM as well as on an ordinary exit.
On demand, because most reads run nothing at all and one that runs nothing should
leave nothing anywhere; by `mkdtemp`, because a round can be read twice on one round
and neither read is the other's log. The pointer in the document names the file the
output really went to, which is the one in there — a read whose document claimed the
output was in the round's own log would be sending the human to last month's.

## Settled

- **Closing the window is reported to the agent** as such, rather than hanging.
- **A blocked call waits forever.** No timeout.
- **Always one window.** Not one at a time — one. Every document goes through
  it, and a second relay never puts a second window on the screen.
- **The window is not permanent.** It comes with the first document and goes
  when the line runs dry. It stopped leaving for as long as relay owned the key
  that starts a task; that key moved out of relay, and this went back with it.
- **relay runs no command of the human's.** It shows a document and prints an
  answer to the agent that asked for one. A gesture that starts work belongs to
  the window that holds the documents, not to the document.
- **What the session is about is always reachable.** Reversed twice. It used to be
  carried above every document by relay, on the argument that an obligation every
  document carries cannot rest on an agent remembering; then it moved out of relay.
  relay has no flag for it and says nothing about it.
- **One document at a time.** The next appears the moment the current one is
  answered. No tabs, no list of what is waiting.
- **Closing the window dismisses everything**, not only the document on screen.
  Chosen against the recommendation at the time, and deliberately: it is the
  "get them all off my screen" gesture.
- **The queue is invisible.** The window does not say how many are behind it.
  The next one appearing is the whole signal.
- **Markdown for v1.** Richer artifact-style documents are the eventual goal,
  but HTML is heavy and models are still poor at SVG, so: markdown now.
- **Diagrams are Mermaid, drawn in the window, laid out with dagre.** Agents
  already write Mermaid well and GitHub draws the same fence. PlantUML needs Java
  on the machine or sends the text to a server; nomnoml is smaller, but its traps
  draw a wrong picture with no error; D2 is the largest, needs the page's content
  policy loosened, and drew the tallest picture. dagre over ELK: the same nine
  classes came out 849 px tall against 967, drawn twice as fast, and leaving ELK
  out of the bundle saves 1.5 MB. Mermaid is its own 3.6 MB script, fetched only
  by a document that has a fence, so a document without one opens as fast as
  before. A diagram cannot change the colours, the font, the layout or
  `securityLevel`, which stays `strict`: those keys are in Mermaid's `secure`
  list, which strips them from a `%%{init}%%` line and from front matter. The
  picture then goes through the same cleaner as any HTML block.
- **The terminal is not relay's.** relay only takes what it hands
  over into the document.
- **`gx` hands the link to the machine**, rather than relay having any opinion
  about which browser or opening one in the window. What it will hand over is an
  allow-list of schemes, checked in the page and again in the CLI.

## Out of scope for v1

- Rich/HTML documents
- Margin comments anchored to a selection. A comment in a `diff` block is an
  ordinary line of the document rather than an anchor into one, which is why it
  needs no margin to live in and no selection to hang from.
- Folding long runs of context inside a diff. It was considered and dropped: a
  fold is a replace decoration, and replacing lines inside the one block whose
  whole point is that its lines stay editable text is the wrong direction to
  push this in for a patch of reviewable size.
- A command palette. `:run`, `:res`, `:raw`, `:fold`, `:take` and the rest have
  earned one
  between them, and it is the natural way to find a key you have not learnt yet
  — but it is a feature about all of them rather than part of any one, so it
  waits.
- Structured JSON return
- Widgets beyond the task-list box (radio, text field)
- Live-preview markdown rendering
- An index UI browsing past relays
