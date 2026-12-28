import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

import { candidates, preview } from "./preview.ts";

const root = mkdtempSync(join(tmpdir(), "preview-"));
try {
  const checkout = join(root, "checkout");
  const inside = join(checkout, "packages", "app");
  const notes = join(root, "notes");
  mkdirSync(join(checkout, ".git"), { recursive: true });
  mkdirSync(join(inside, "src"), { recursive: true });
  mkdirSync(notes);
  writeFileSync(join(checkout, "top.ts"), "top\n");
  writeFileSync(join(inside, "src", "main.ts"), "main\n");
  writeFileSync(join(notes, "beside.md"), "beside\n");
  writeFileSync(join(checkout, "image.bin"), Buffer.from([1, 0, 2]));
  writeFileSync(join(checkout, "huge.log"), "x".repeat((2 << 20) + 1));
  const source = join(notes, "question.md");
  const read = (wanted: string) => preview(wanted, inside, source);

  assert.deepEqual(await read("src/main.ts"), { path: join(inside, "src", "main.ts"), text: "main\n" });
  assert.equal((await read("top.ts")).text, "top\n");
  assert.equal((await read("b/top.ts")).text, "top\n");
  assert.equal((await read("beside.md")).text, "beside\n");
  assert.equal((await read(join(checkout, "top.ts"))).text, "top\n");
  await assert.rejects(read("missing.ts"), /no such file/);
  await assert.rejects(read("src"), /no such file/);
  await assert.rejects(read("image.bin"), /not a text file/);
  await assert.rejects(read("huge.log"), /too large/);
  assert.deepEqual(candidates("~/a.ts", inside, source), [join(homedir(), "a.ts")]);
} finally {
  rmSync(root, { recursive: true });
}
console.log("ok preview finds files in the launch folder, its checkout and beside the document");
