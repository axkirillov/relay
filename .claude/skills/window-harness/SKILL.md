---
name: window-harness
description: Verify relay UI, editor, vim keybinding, decoration, rendering, and shell-window changes end to end by driving Electron directly. Use when a change touches ui/src or the shared shell window and unit tests cannot verify it.
---

# Verifying relay window behavior

Unit tests cover pure functions; drive Electron when verifying keystrokes, decorations, rendering, diff output, or shared-window queueing. Copy `reference/harness.cjs` into a scratchpad directory, add checks, and delete it afterward.

## Avoid Electron when a cheaper check works

- **Dismissal logic (`outcome === null`):** `~/.relay/closed` (`{at, url}`) is a plain JSON file. Test dismissal, exit codes, and queue handling in plain Node under a private `RELAY_QUEUE_DIR`.
- **Saved draft state:** query `GET <url>/prefill` over HTTP (works even after the page navigates away).
- **Layout-only checks:** load the URL, inspect `.cm-line` texts, capture one screenshot, and exit — no synthetic keys needed.

## Running a harness

```sh
"$(cat scratchpad/electron.path)" scratchpad/mycheck.cjs scratchpad/doc.md scratchpad/shots
```

- **Avoid putting the word `relay` on a Bash command line:** hooks treat it as a live Relay round. Wrap the invocation (and any repeated test loop) in a scratchpad shell script and run that script in the background writing to a log file.
- Cache the Electron binary path once and verify the file does not contain a download banner from `require("electron")`.
- Create the screenshot directory before launching (missing directories cause unhandled rejections that leave Electron hanging).
- Set a hard deadline (`setTimeout` that logs and calls `app.exit(1)`).
- Keep non-screenshot windows off the user's keyboard: build with `show: false` and `backgroundThrottling: false`, then `setOpacity(0)` and `showInactive()`. Add `app.on("window-all-closed", () => {})` for multi-round suites.
- For screenshots, call `win.focus()`, `app.focus({ steal: true })`, wait ~1s so `capturePage` is not stale, and print the asserted DOM state beside each shot. Skip screenshots in invisible runs and race any `capturePage()` call against a short timeout (stalled captures starve the window heartbeat).

## Spawning relay inside the harness

```js
spawn("node", ["dist/relay.js", doc], {
  cwd: repo,
  env: { ...process.env, RELAY_NO_OPEN: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
```

- Always run `node <repo>/dist/relay.js` after building — never the installed `relay` shim (which runs the main checkout). Read `const repo = process.env.RELAY_REPO || process.cwd()`, and re-run against main after merging and rebuilding.
- Set `RELAY_NO_OPEN=1` for standalone editor harnesses; omit it when driving the shared shell.
- Let the harness own the relay process and pass an absolute path (`path.resolve()`) for the document.
- Parse the URL from stderr (`/http:\/\/127\.0\.0\.1:\d+\//`) and also reject that promise if the relay exits early (including collected stderr).
- Finish with a real `⌘S` and assert on the unified diff printed to relay's stdout.

## Driving the shared shell (`dist/shell.cjs`)

`require("<worktree>/dist/shell.cjs")` runs the real shell in-process so `BrowserWindow.getAllWindows()[0]` is the live window and no second window spawns.

- Always set a private `RELAY_QUEUE_DIR` (isolates queue, `window.json`, `closed`, `userData` lock, round directories, and the task hook).
- Seed the queue before requiring `shell.cjs` with an old-timestamp ticket carrying your PID and no `url` so the grace timer does not quit before relays start; delete it when ready.
- Time arrivals precisely by writing `<ms>-<pid>.json` (`{pid, since, rank, url}`) pointing at a `RELAY_NO_OPEN=1` relay.
- Identify the active document via `location.href` and boot readiness via `!!document.querySelector(".cm-content")`.
- Race every `executeJavaScript` call against a timeout (in-flight calls never settle across navigations).
- Run invisibly without stealing focus: set `w.setOpacity(0)` on `browser-window-created`, patch `focus` and `app.focus` to count calls without calling through, keep `show`/`showInactive`/`loadURL` calling through, and call `document.querySelector(".cm-content").focus()` after each navigation.

### Edge cases to test explicitly

- **Footer with queued items:** `#queue:empty` is hidden. Populate `#queue` on a 50ms interval (overriding 1s `/queue` polling) and compare vertical centers of footer controls.
- **Pre-rebuild queued relay:** build the previous commit in a worktree, copy the new `relay.js` over its bundle, launch with `RELAY_REPO`, and test a late-bound key such as `⌃J`.

## Delivering keyboard and mouse input

- Printable keys require `keyDown`, `char`, `keyUp` in order; normal-mode keys work with `keyDown`/`keyUp`. `Enter` on a focused button also needs `char: "\r"` (`Return` is not valid in Electron).
- Pace keys ~45–60ms apart, wait ~150ms before `Enter`, and open ex/search prompts as their own event followed by ~250ms before typing.
- Prompt openers (such as `/`) and drags drop intermittently: assert landed text and prompt `.cm-vim-panel input` values immediately, log DOM text in downstream failures, and run mouse checks 3× paired with an always-working control (such as footer text).
- Wait ~900ms after the final keystroke before sending `⌘S` so CodeMirror flushes its state, and compare stdout against a DOM read taken at accept time. Pair new shortcuts with a `⌘S` control.
- For mouse clicks, target a `Range.getBoundingClientRect()` around the exact word, scroll the target inside the scroller first (out-of-bounds clicks blur the editor), and send `clickCount: 1` then `clickCount: 2` for double-click.

## Reading DOM, styles, and terminal panes

- `executeJavaScript` runs in an isolated world (patching `window.fetch` won't see page calls). Observe page events with `document.addEventListener`, and assert `location.href` stays on relay's URL after link clicks.
- Intercept spawned external programs (such as `open`) by putting an executable stand-in first on relay's `PATH` (`scripts/open.sh` pattern), verifying `statSync().mode & 0o111` up front, and passing its log path in relay's `env`.
- `EditorView` is unreachable from the DOM; read `.cm-line` text while excluding `.cm-relay-del` inline deletion widgets, and trust the accepted diff over DOM text.
- CodeMirror virtualizes the viewport: navigate by unique `/pattern` searches rather than line numbers, bring widgets back into view before querying, guard `querySelector`, and assert targets start off-screen before testing scroll.
- Read the caret's line from the native DOM selection (`focusNode` → enclosing `.cm-line`), not `.cm-cursor` (hidden when unfocused).
- Assert syntax highlighting on leaf spans (`!s.querySelector("span")`) using computed `color` (not opaque `ͼN` HighlightStyle classes) and count distinct colors (≥3). For paint-order / selection-wash checks, sample `capturePage().toBitmap()` (BGRA scaled by `size.width / contentWidth`) 40px right of text across two selected lines.
- **Embedded terminal panes:** send an ordinary key between synthetic `⌃`-keys (such as `⌃↵`) and `:` ex commands so `:` is not swallowed; verify terminal painting by screenshot (`.xterm-rows` `textContent` can read empty); confirm the pane closed before the next test; use `⌥`-drag (`macOptionClickForcesSelection`) to force-select on macOS.

## Process cleanup and synthetic paste

- Never run `pkill -f relay.js`; kill spawned PIDs and private queue ticket PIDs on every exit path, including the deadline. Use `sleep 3[0]` with `pgrep -f`, and do not put long-running commands last in `sh -c` if matching wrapper argv.
- Wait for `window.json` (not `pgrep -P <relay>`) before killing a window PID; use `kill -9` to test sudden window death without writing a tombstone. Bound all wait loops in smoke scripts.
- To test paste without touching the user's clipboard, dispatch `new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })` on `.cm-content` using `DataTransfer` (any paste in normal mode switches vim to INSERT).
