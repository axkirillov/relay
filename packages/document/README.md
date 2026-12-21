# @axkirillov/relay-document

Serve one Markdown document on loopback. The host shows the returned URL and owns the server lifetime. No Relay executable, window, queue ticket or saved round is involved.

```js
import { openDocument } from "@axkirillov/relay-document";
import { readFile, mkdtemp } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";

const file = resolve("question.md");
const logs = await mkdtemp(join(tmpdir(), "question-"));
const document = await openDocument({ file, text: await readFile(file, "utf8"), logs: () => logs });
try {
  console.error(document.url);
  console.log((await document.answer).report);
} finally {
  document.close();
}
```

Use a dedicated writable directory for each document's pasted images and command output. Only show the URL to a trusted local user who can run shell commands. Install the optional `node-pty` peer for interactive terminals. Set `cwd` to run commands there.

Pass `framed: true` to omit the window header, `lineNumbers: false` to omit the gutter, `footer: false` to hide the mode, status and button bar, or `keymap: "standard"` for direct typing. The default is Vim. The page exposes `window.relayText()` for hosts with their own buttons. Calling `document.reply(edited)` formats the same answer as the page, including its unified patch and comment report. It does not close the server or resolve `document.answer`.
