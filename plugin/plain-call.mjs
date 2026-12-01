const path = `(?:[\\w./~@%+:=-]+|"[\\w ./~@%+:=-]+"|'[\\w ./~@%+:=-]+')`;
const call = new RegExp(`^[ \\t]*(?:~\\/\\.local\\/bin\\/)?relay[ \\t]+(?:--cwd[ \\t]+(${path})[ \\t]+)?(${path})[ \\t]*$`, "u");

function unquote(word) {
  return word?.startsWith('"') || word?.startsWith("'") ? word.slice(1, -1) : word;
}

export function relayDocumentPath(command) {
  if (/[\r\n]/u.test(command)) return undefined;
  const match = call.exec(command);
  if (!match) return undefined;
  const cwd = unquote(match[1]);
  const file = unquote(match[2]);
  if (cwd?.startsWith("-") || file.startsWith("-")) return undefined;
  return file;
}
