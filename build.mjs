import { readlink, rename, symlink } from "node:fs/promises";
import { basename } from "node:path";

import { buildRelay } from "./bundle.mjs";
import { pruneBuilds } from "./src/builds.ts";

const dev = process.argv.includes("--dev");
const id = `${new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15)}-${process.pid}`;
const out = `dist/builds/${id}`;

await buildRelay(out, dev);

const previous = await readlink("dist/current").catch(() => undefined);
await point("dist/current", `builds/${id}`);
await point("dist/relay.js", "current/relay.js");
await point("dist/shell.cjs", "current/shell.cjs");
pruneBuilds("dist/builds", [id, previous && basename(previous)]);

async function point(link, target) {
  const next = `${link}.${id}`;
  await symlink(target, next);
  await rename(next, link);
}
