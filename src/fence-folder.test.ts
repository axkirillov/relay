import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { documentArgs, fenceFolder } from "./fence-folder.ts";
import { start } from "./run.ts";
import { runQueue } from "./queue-worker.ts";

const temp = realpathSync(mkdtempSync(join(tmpdir(), "relay-cwd-")));
const original = process.cwd();
const config = join(temp, "config.json");
try {
  process.chdir(temp);
  assert.deepEqual(documentArgs(["doc.md"]), { file: "doc.md" });
  assert.deepEqual(documentArgs(["--cwd", "work here", "doc.md"]), { file: "doc.md", cwd: "work here" });
  for (const bad of [["--cwd"], ["--cwd", "doc.md"], ["--cwd", "a", "--read"], ["--cwd", "a", "b", "c"]]) assert.equal(documentArgs(bad), undefined);
  assert.equal(fenceFolder(undefined, config).cwd, temp);
  assert.throws(() => fenceFolder("missing", config), /not a fence directory/);
  mkdirSync("work here");
  writeFileSync(config, '{"fenceShell":"relative"}');
  assert.throws(() => fenceFolder("work here", config), /fenceShell/);
  const shell = join(temp, "fence shell");
  writeFileSync(shell, '#!/bin/sh\nprintf "custom:"; exec /bin/sh "$@"\n', { mode: 0o755 });
  writeFileSync(config, JSON.stringify({ fenceShell: shell }));
  const target = fenceFolder("work here", config);
  const expected = `custom:${target.cwd}\n`;
  let output = "";
  const log = join(temp, "run.log");
  assert.equal(await start("pwd", target.cwd, text => { output += text; }, log, undefined, target.shell).done, 0);
  assert.equal(output, expected);
  await runQueue({ ...target, dir: temp, started: { 1: `${log}.status` }, finished: {}, waiting: [{ id: 2, previous: 1, command: "pwd" }] });
  assert.equal(readFileSync(join(temp, "queue-2.log"), "utf8"), expected);
  assert.equal(process.cwd(), temp);
} finally { process.chdir(original); rmSync(temp, { recursive: true, force: true }); }
