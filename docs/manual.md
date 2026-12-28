# The Relay manual

Everything Relay does. For what it is and how to install it, start with the [README](../README.md).

```
relay <file.md>
```

The relay window comes up with the document in a modal (vim) editor. The human
edits it anywhere they like; their edits are highlighted live against what the
agent sent. On accept the document leaves the screen and the unified diff of
their edits is printed to stdout.

- exit **0** — accepted; stdout is the diff, or `no changes — the human accepted
  the document as written` when they changed nothing
- exit **1** — the window was closed without a reply; stdout is empty
- exit **2** — bad usage, or the file could not be read

The window does not belong to the process that asked. `relay <file.md>` starts
the window's server as a process of its own and passes its output and exit code
back. Killing relay, or closing the session that ran it, leaves the window open
and in line; an answer sent after that is still saved in `~/.relay/<round>/`.

The document is rendered, not shown as source: markdown tables, HTML and inline
SVG are drawn in place, so a diagram or a chart written into the document arrives
as a picture. So is a ```` ```mermaid ```` fence — a class diagram, a flowchart, a
sequence diagram, or a chart: bars and lines, a pie, a 2×2, a sankey — in the window's own colours. One Mermaid cannot draw stays as
code, with Mermaid's reason in red under it and the document's line number in
that, so `:N` goes to the mistake. Right-click a drawn diagram, or any inline SVG,
to save it as a PNG or copy it to the clipboard as one. Images do too — `![](shot.png)` beside the
document, or an `https:` one. `⌘V` pastes a screenshot or a copied image: relay
saves it with the round and the line it adds carries the image's full path. A click leaves what is drawn alone, so the mouse
can read it: drag across a rendered paragraph or a table cell and the words
highlight, double-click and one word does, and `⌘C` copies exactly what is lit. A
link in a rendered block opens where `gx` sends one, and a `<details>` opens on a
click.

To edit one, get the caret in, and a block shows its source for as long as the
caret is there. `j` and `k` step into a table, because a table's source is the
table as text — one line per row, and a cell is a place to type. They step over
an HTML block, a diagram or an image, because that source is markup. An addressed
jump gets into any of them: `:17` to the line, or `/pattern` to the words, which
is what the line numbers are for. `:raw` toggles the whole document back to
source and out again.

A command the agent wants run can be run in the window. `]r` and `[r` put the
cursor in the next or previous shell fence. Put the cursor in any
shell fence — ```` ```sh ````, `bash`, `zsh`, `shell`, `console` — and press
`⌃J` (or `:run`); its output streams in directly below as a ```` ````output ````
block, so the diff carries it back. Running another fence while one is active
asks whether to Queue or run in Parallel. Queued fences use the commands as they
were when queued and run in order only while each preceding command succeeds;
a failure or stop skips the rest of that chain. Accept does not wait: pending
queued commands continue in the background, with their progress and output paths
in the queue report named under each queued fence. Closing without accepting
cancels the queue. Each block shows its run number, status and elapsed time:
Queued, Running, Succeeded, Failed, Stopped or Skipped. **Stop** beside a running
block stops that run only; `⌃C` still stops the latest active run. Queued time is
labelled as waiting, and the timer freezes when the run finishes. If the command
is edited after starting or queuing it, the badge says **command edited**; its
tooltip keeps the command that actually runs. These badges belong to the current
view, not the document or the diff.

Normal and queued fences run in Relay's launch directory. Use `relay --cwd <directory> <file.md>` to run them somewhere else for one window. Both paths are relative to the launch directory; `--cwd` changes neither the document path nor which task owns the window. An invalid directory is an error. Interactive terminals and `--read` keep their original shell and directory behavior.

To provide a different shell for normal and queued fences, set `fenceShell` in `~/.relay/config.json` to an absolute executable path. Relay invokes it in the chosen directory as `<executable> -c <script>` only when a fence runs, never when the document opens. Without this setting it uses `$SHELL` or `/bin/sh`.

A command that asks questions needs a terminal. `⌃⇧J` (or `:run!`) runs the
fence in a live terminal drawn under it, with your keys going to the command.
`⌃⇧J` switches between the terminal and the document. When the command ends,
what was on the terminal becomes the ```` ````output ```` block, with `[exit N]`
if it failed. Accepting stops a terminal that is still running and keeps its
screen, marked `[stopped at accept]`.

Running the block again replaces its last output and completed badges, while
overlapping runs keep separate badges. `:res` takes an output you would rather
not send back out. Long output is folded to its last twenty lines — every line is still
there. Clicking the `… N earlier lines` notice opens the fold, `zc` or `:fold`
closes it again, and `:raw` shows the lot. Output taller than the window goes to
`~/.relay/<round>/run-N.log` instead, and the block keeps a windowful of it, a
pointer to that file, and its last twenty lines.

A question with options can be answered without typing. A markdown task list —
`- [ ] yes`, `- [ ] no` — is drawn as boxes, and `⌃J` on an item's line ticks or
unticks it, in normal mode or insert mode. `]x` and `[x` put the cursor in the
next or previous box, ticked or not. The tick is the text `[x]`, so the
diff carries it back like any other edit, and a question can still be answered in
words anywhere around it.

In the window: `⌘S` or `ZZ` sends your reply — `:wq`, `:x` and `:acc` do too.
`⌘A` or `:agree` sends it as well, and the agent gets the line *the user agrees
with the agent's proposals* after the diff; in insert mode `⌘A` selects all. `:q`
closes without replying, `:w` saves the draft now, and `:res` puts a stretch of
the document back the way it arrived: the cursor line in normal mode, the
selection in visual mode, or a range like `:12,18res`. Lines are numbered so they
can be pointed at in a reply. When a draft cannot be saved, the footer says
**Draft not saved · Retry** until the text on screen is saved.
Whatever a yank or a delete takes reaches the system clipboard as well as vim's
own register — vim's `clipboard=unnamed` — so what `y` picks up leaves the window
with you.

The footer keeps mode, edit count, **Agree** and **Send** in place. Its second row shows
one action for the cursor: **Run**, **Tick/Untick**, **Open link**, or a mode
change, with the key beside it. You can click that action too. Status messages
and the waiting-document count share this row without moving Send. **Help**
(or `:help`) opens the shortcut list; Escape closes it and returns to the editor.
The document stays narrow and centred.

## The task, and where the answer lives

relay does not put the task above the document any more, and it no longer has a flag for
it either.

What relay keeps is the ledger: `~/.relay/tasks/` holds a directory per task with a
symlink per round, and relay files its own round there as each document goes up. Nothing
is copied.

## A round that already happened

Every relay leaves its whole exchange in `~/.relay/<round>/`, and `relay --read
<round>` opens one again — the id of a directory in there, or the path to one. It
serves that round on loopback, prints the URL on the first line of stdout, and waits
until it is killed. No window, no place in the queue, no round of its own — and
nothing written into the round it opens, a command's output included.

The page shows the round as it looked the day it arrived — what you accepted, your
own lines still lit against what the agent sent. It is read-only, and vim is still
vim in it, so a line can be yanked out of a round from last week. A command in it
runs in the worktree that round came from; if that tree is gone, the block says so
rather than running it somewhere else. The footer shows **Read only** and
**Close**, not Accept. Help lists only the available actions; **Back to round**
closes Help.

## Reviewing a diff

A ```` ```diff ```` block is a review you can write in. Edit the patch where it
stands, and any line you write that does not open with a diff marker is a
comment — those come back to the agent under the diff, each one located as
`file:line`, so a remark beside a hunk arrives knowing which line it is about.

A patch of a Markdown file can hold a fence of its own. An unchanged ```` ``` ````
line in it opens with a space, and Markdown closes the diff on it, so the rest
would show as plain text. relay refuses such a document with exit 2 and names the
line; open the diff with more backticks than any fence inside it.

While the cursor is in a diff, a compact filename bar names the file the cursor
is in; above the first header, that is the first file. Elsewhere the bar shows
once a file's header scrolls out of view, and follows the file at the top of the
document. Click it, or focus it and press Enter or Space, to return to that
header. It also works in saved, read-only rounds.

For reviews with multiple named files, **N files** beside that bar opens a compact
file list. Each row shows added and removed line counts from the displayed patch;
the current file is marked. Repeated filenames share a row with combined counts
and jump to their first header. Choose a row to jump there and close the list.
`⌘O` opens the list for the diff under the cursor, in any mode, and in normal
mode `]f` or `[f` jumps to the next or previous file without it. The button names `⌘O`, and
the open list names its keys. Tab reaches the controls. In the open list, `j` or ↓
moves down and `k` or ↑ moves up, wrapping at either end. Home and End move to the
first and last files. Enter or Space chooses a file. Toggle **N files** again or leave the list to
close it without jumping. Escape also closes it in an editable round. Long lists scroll within
the panel, without widening the document.

## gx opens the link

Put the cursor on a link — `https://example.com/x`, `<https://example.com/x>`,
`[the ticket](https://example.com/x)`, all the same — and press `gx`. It opens
wherever your machine opens links. A link further along the line is still the one
that opens, so the cursor does not have to be placed just so.

`https`, `http` and `mailto` count, and a bare `www.example.com` goes out
as https. Nothing else does: a `javascript:` in a document is text and stays
text. If there is no link under the cursor the footer says so, and nothing opens.

## gf edits a local file

Put the cursor on a plain path or Markdown file link and press `gf`, or select a
path in visual mode. `src/main.ts:42:7` and `src/main.ts#L42` include a position.
Quote paths containing spaces or put them in backticks. Rendered local links and
`file://` links also open this way. relay hands the path to
`relayBridge.openFile` when the page has a `relayBridge`; without one, it previews the file.

## K previews a file

Put the cursor on a path and press `K` to read that file over the document, coloured
and scrolled to its line. It takes the same paths as `gf`. A relative path is looked for
in the folder the document's commands run in, then at the root of that folder's Git
checkout, then beside the document. A diff's `a/` or `b/` prefix may stay on. `j`, `k`,
`⌃D`, `⌃U`, `g` and `G` scroll; Escape, `q` or `K` closes it. The preview is read-only,
adds nothing to your reply, and refuses binary files and files over 2 MB.

## The terminal

relay has none of its own. When the page has a `relayBridge`, it can call
`relayBridge.onTerminalOutput` to put a selection, or a command and its output, into the
document at the cursor as a `console` block. A read-only document refuses it and says so
in the footer.

There is one relay window, and every document goes through it. Start a relay
while another is up and it waits its turn; its document appears in the same
window the moment the one ahead of it is answered. Four agents asking at once is
one window and four documents in a row — never four things in your alt-tab, and
never a doubt about which one to read first. Closing the window dismisses them
all: it is the gesture for clearing the screen, not for skipping one document.

Unless one of them matters more. Mark a session and its documents go in front of
every other session's, however long those have been waiting — run
`relay --priority` in the worktree itself
(`relay --priority off` takes it back). A session here is the worktree, the same
thing the answer is keyed on, so restarting the agent in it does not lose the mark.

The mark applies to the document already waiting, not just the next one: it is
read every time the queue is read. Marking a session hands it the screen at once,
and letting it go hands the screen back. Arrival still decides within the mark —
two questions from the marked session arrive in the order they were asked — and
nothing an agent does sets or clears a mark.

The window is nobody's in particular. Whichever relay finds none up starts it,
and it stays for the ones behind, then goes on its own once nothing is in the queue —
so no MCP server, no daemon and no registration. One process per relay, for as
long as the human takes, and nothing left running between calls. Any agent that
can run a command can use it.

## The agent plugin

`plugin/` makes an agent talk to you only through relay. It carries:

- the skills `relay`, `relay-html` and `relay-mermaid`;
- the Clear output style, which tells the agent that the terminal is not read
  and relay is the one channel to you;
- for Claude Code, a hook that lets a plain `relay <file>` call run without
  asking;
- for pi, the same skills and style, and, over `pi.events` when a session
  starts: `auto-mode:trust` lets a plain `relay <file>` through, alone in its
  batch; `secret-scanner:paths` has the document scanned before it opens;
  `background-bash:hold` makes relay run in the background and holds the turn
  while its window is open. Extensions that do not listen ignore them.

`relay --plugin-dir` prints the folder. Load it for one session:

```sh
claude --plugin-dir "$(relay --plugin-dir)"
pi -e "$(relay --plugin-dir)/pi/index.ts"
```

Or install it for every session:

```sh
claude plugin marketplace add axkirillov/relay
claude plugin install relay@relay
pi install git:github.com/axkirillov/relay
```

The Clear style forces itself on in every session the plugin loads in, so
load it where you want relay to be the only channel.

## Install from source

Node 22 or newer, and pnpm. Then a clone, a build, and a link from anywhere on
your PATH:

```sh
git clone https://github.com/axkirillov/relay
cd relay
pnpm install
pnpm build
ln -s "$PWD/dist/relay.js" ~/.local/bin/relay
```

`relay <file.md>` from anywhere after that. The build leaves `dist/` beside the
source and the link points into it, so the clone stays where it is and
`git pull && pnpm build` is the upgrade. macOS and Linux; the window is Electron,
and Windows is not a story it tells.

Each build goes into a folder of its own under `dist/builds/`, and `dist/current`
is switched to it only once it is complete. `dist/relay.js` and `dist/shell.cjs`
lead through `dist/current`. A relay that is already running keeps reading the
build it started from, so a rebuild never changes what an open window is served.
A build stays while a running relay uses it, and the build before the current one
always stays; the next build removes the rest.

## Build

```
pnpm install
pnpm build        # a new dist/builds/<id>/ (relay.js, shell.cjs, queue-worker.js, the editor bundle, Mermaid's), then dist/current
pnpm check        # types
pnpm test         # the line arithmetic behind :res, the queue, the window's presence, the plugin's hooks
pnpm smoke        # end to end, no window: two relays of one task, the second carrying the first
pnpm smoke:package # the packed npm package installs, serves and returns a diff
pnpm smoke:open   # the link under the cursor out to the machine's opener, whole and as data
pnpm smoke:queue  # two relays, one window, in turn — opens a real window briefly
pnpm smoke:priority # a marked session's document jumps one already waiting, no window
pnpm smoke:dismiss # closing the window dismisses the queued relay too
pnpm smoke:read   # saved rounds stay read-only, including their logs
pnpm smoke:queue-handoff # queued commands survive acceptance
pnpm smoke:detach # an active command survives acceptance
pnpm smoke:outlive # killing relay leaves its window open, and the answer is still saved
pnpm smoke:versioned # a rebuild leaves a running relay on its own build; unused builds go
pnpm smoke:controls # headless Chrome: contextual footer, Help, run badges and Stop
```

The queue and dismiss suites put a real window on the screen for a few
seconds and take focus. Run smoke suites in the background. `smoke:controls`
uses synthetic documents and an isolated relay queue; it prints the directory
holding its screenshots. It needs Chrome at the macOS default path or
`google-chrome` on Linux; set `CHROME_PATH` to use another location.

Rendered blocks are indexed when the document or syntax tree changes, not on each
cursor move. Original-text checks are reused only for blocks still in the current
document; deleted versions do not accumulate in the cache. Raw mode drops the
index. `ui/src/render-cache.test.ts` checks that cursor moves do no extra tree
walks or original-text searches, while edits, parsing progress, selection and
raw-mode changes still update the rendered view.

`RELAY_NO_OPEN=1` serves the document without opening a window, and skips the
queue with it.
`RELAY_DEBUG=1` lets the window's own output through to stderr.
`RELAY_PREFILL=<file>` opens the editor on `<file>` while still diffing against
the document — so the diff view can be looked at without typing into it.

A page that hosts the window can call `window.relayText()` to read what the
editor holds right now, unsaved keystrokes included.

Every relay is kept in `~/.relay/<timestamp>-<slug>/` — the agent only gets a
diff back, so what it was diffed against has to live somewhere. Beside it,
`~/.relay/tasks/<task>-<hash>/` says which of those rounds are one task, a symlink
each, and holds a `priority` file when that session is the one to go first,
`~/.relay/queue/` holds a ticket per relay waiting for the screen,
`~/.relay/window.json` is the window saying it is up, and `~/.relay/closed`
records the last time the human closed it. `~/.relay/themes/` holds the colour
themes, YAML files that name Catppuccin's colours, and `~/.relay/config.json`
picks one with `{ "theme": "<name>" }` (see [DESIGN.md](../DESIGN.md)). `RELAY_QUEUE_DIR` moves the lot — a
test pointed at a temp directory takes the window with it.

See [SPEC.md](../SPEC.md).
