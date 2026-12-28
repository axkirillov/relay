import { cp, rm } from "node:fs/promises";

import { buildRelay } from "../../bundle.mjs";

const home = "packages/relay";

await rm(`${home}/dist`, { recursive: true, force: true });
await rm(`${home}/plugin`, { recursive: true, force: true });
await buildRelay(`${home}/dist/release/app`, false);
await cp("plugin", `${home}/plugin`, { recursive: true, filter: (path) => !/\.test\.m?[jt]s$/.test(path) });
