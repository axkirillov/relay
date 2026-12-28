import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";

export type Preview = { path: string; text: string };

const maxPreviewBytes = 2 << 20;

export async function preview(wanted: string, cwd: string, source: string): Promise<Preview> {
  for (const path of candidates(wanted, cwd, source)) {
    const info = await stat(path).catch(() => null);
    if (!info?.isFile()) continue;
    if (info.size > maxPreviewBytes) throw new Error(`${basename(path)} is too large to preview`);
    const bytes = await readFile(path);
    if (bytes.includes(0)) throw new Error(`${basename(path)} is not a text file`);
    return { path, text: bytes.toString("utf8") };
  }
  throw new Error(`no such file — ${wanted}`);
}

export function candidates(wanted: string, cwd: string, source: string): string[] {
  if (wanted.startsWith("~/")) return [join(homedir(), wanted.slice(2))];
  if (isAbsolute(wanted)) return [wanted];
  const names = [wanted];
  if (/^[ab]\//.test(wanted)) names.push(wanted.slice(2));
  const folders = [cwd, checkoutOf(cwd), dirname(resolve(source))].filter((folder) => folder !== null);
  return [...new Set(names.flatMap((name) => folders.map((folder) => resolve(folder, name))))];
}

function checkoutOf(folder: string): string | null {
  for (let at = resolve(folder); ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return null;
  }
}
