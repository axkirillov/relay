import { relative } from "node:path";
import { createTwoFilesPatch, structuredPatch } from "diff";

import { commentReport } from "../../src/diff.ts";
import { fenceFolder } from "../../src/fence-folder.ts";
import { serve } from "../../src/server.ts";

export const agreement: string = "the user agrees with the agent's proposals";

export type DocumentOptions = {
  file: string;
  text: string;
  logs: () => string;
  prefill?: string;
  cwd?: string;
  fences?: { cwd: string; shell: string };
  framed?: boolean;
  keymap?: "standard" | "vim";
  lineNumbers?: boolean;
  footer?: boolean;
  onDraft?: (text: string) => void;
  behind?: () => number;
};

export type Answer = { edited: string; patch: string; report: string };
export type OpenDocument = {
  url: string;
  answer: Promise<Answer>;
  reply(edited?: string, agreed?: boolean): Answer;
  close(): void;
};

export async function openDocument(options: DocumentOptions): Promise<OpenDocument> {
  const { file, text, logs, prefill = text, cwd, fences = fenceFolder(cwd), ...page } = options;
  const server = await serve(file, text, prefill, logs, { ...page, fences, cwd });
  const rel = relative(process.cwd(), file);
  const name = !rel || rel.startsWith("..") ? file : rel;

  function reply(edited = text, agreed = false): Answer {
    const patch = createTwoFilesPatch(name, name, text, edited).replace(/^(Index:.*\n)?={10,}\n/, "");
    const changed = structuredPatch(name, name, text, edited).hunks.length > 0;
    const message = changed ? patch + commentReport(edited) : "no changes — the human accepted the document as written\n";
    return { edited, patch, report: agreed ? message + "\n" + agreement + "\n" : message };
  }

  return {
    url: server.url,
    answer: server.accepted.then(({ doc, agreed }) => reply(doc, agreed)),
    reply,
    close: server.close,
  };
}
