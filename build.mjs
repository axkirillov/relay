import { buildDocumentAssets } from "./packages/document/assets.mjs";
import { build } from "esbuild";
import { chmod, readlink, rename, symlink } from "node:fs/promises";
import { basename } from "node:path";

import { pruneBuilds } from "./src/builds.ts";

const dev = process.argv.includes("--dev");
const id = `${new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15)}-${process.pid}`;
const out = `dist/builds/${id}`;

await build({
  entryPoints: ["src/cli.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: `${out}/relay.js`,
  external: ["electron", "node-pty"],
  banner: { js: '#!/usr/bin/env node\nimport { createRequire as createBundleRequire } from "node:module";\nconst require = createBundleRequire(import.meta.url);' },
  minify: !dev,
  logLevel: "info",
});

await chmod(`${out}/relay.js`, 0o755);

await build({
  entryPoints: ["src/shell.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  outfile: `${out}/shell.cjs`,
  external: ["electron"],
  minify: !dev,
  logLevel: "info",
});

await buildDocumentAssets(out, dev);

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
