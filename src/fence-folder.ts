import { readFileSync, statSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

import { configFile } from "./paths.ts";

export type FenceFolder = { cwd: string; shell: string };

export function documentArgs(args: string[]): { file: string; cwd?: string } | undefined {
  if (args.length === 1 && args[0] && !args[0].startsWith("-")) return { file: args[0] };
  if (args.length === 3 && args[0] === "--cwd" && args[1] && !args[1].startsWith("-") && args[2] && !args[2].startsWith("-")) return { file: args[2], cwd: args[1] };
  return undefined;
}

export function fenceFolder(folder = process.cwd(), file = configFile()): FenceFolder {
  const cwd = resolve(folder);
  if (!statSync(cwd, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`not a fence directory: ${cwd}`);
  let shell = process.env.SHELL || "/bin/sh";
  let text: string;
  try { text = readFileSync(file, "utf8"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { cwd, shell };
    throw error;
  }
  try {
    const config = JSON.parse(text);
    if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("expected an object");
    if (config.fenceShell !== undefined) {
      if (typeof config.fenceShell !== "string" || !isAbsolute(config.fenceShell)) throw new Error("fenceShell must be an absolute path to a shell executable");
      shell = config.fenceShell;
    }
  } catch (error) { throw new Error(`${file}: ${(error as Error).message}`); }
  return { cwd, shell };
}
