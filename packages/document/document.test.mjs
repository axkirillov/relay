import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDocument } from "./dist/index.js";

const dir = mkdtempSync(join(tmpdir(), "relay-document-"));
process.env.RELAY_QUEUE_DIR = join(dir, "queue");
const options = { file: join(dir, "note.md"), text: "hello\n", logs: () => dir, framed: true };
const first = await openDocument(options);
const second = await openDocument({ ...options, keymap: "standard", lineNumbers: false, footer: false });
try {
  const page = await fetch(second.url).then(r => r.text());
  assert.doesNotMatch(page, /<header>/);
  assert.match(page, /data-standard data-unnumbered data-standalone data-footless/);
  assert.doesNotMatch(await fetch(first.url).then(r => r.text()), /<body[^>]*data-footless/);
  for (const asset of ["relay.js", "relay.css", "mermaid.js"]) {
    const response = await fetch(first.url + "assets/" + asset);
    assert.equal(response.status, 200);
    assert.ok((await response.arrayBuffer()).byteLength);
  }
  for (const document of [first, second]) {
    const send = () => fetch(document.url + "accept", { method: "POST", body: "edited\n" });
    assert.equal((await send()).status, 204);
    assert.equal((await send()).status, 409);
    const answer = await document.answer;
    assert.deepEqual(answer, document.reply("edited\n"));
    assert.match(answer.report, /-hello\n\+edited/);
  }
  assert.equal(existsSync(process.env.RELAY_QUEUE_DIR), false);
} finally {
  first.close();
  second.close();
  rmSync(dir, { recursive: true, force: true });
}
