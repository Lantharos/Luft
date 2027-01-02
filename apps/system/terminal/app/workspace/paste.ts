import { t, type PlainMessageId } from "@lantharos/kontur";

const RISKS: [RegExp, PlainMessageId][] = [
  [/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/, "terminal-paste-control"],
  [/\b(sudo|doas|pkexec|su)\s/, "terminal-paste-administrator"],
  [/\brm\s+-[a-zA-Z]*[rf]|\bmkfs\b|\bdd\s+[^|]*\bof=|>\s*\/dev\/(sd|nvme|hd|vd)/, "terminal-paste-destructive"],
  [/\b(curl|wget)\b[^|\n]*\|\s*(sudo\s+)?(ba|z|fi|da)?sh\b/, "terminal-paste-script"],
];

export interface Danger {
  /** Why to think twice. */
  reason: string;
  /** Where the text gives it away. */
  from?: number;
  to?: number;
}

export function dangers(text: string, bracketed: boolean): Danger[] {
  const found: Danger[] = RISKS.flatMap(([pattern, reason]) => {
    const match = pattern.exec(text);
    return match ? [{ reason: t(reason), from: match.index, to: match.index + match[0].length }] : [];
  });
  const lines = text.replace(/\r?\n$/, "").split(/\r?\n|\r/).length;
  return lines > 1 && !bracketed ? [{ reason: t("terminal-paste-lines", { count: lines }) }, ...found] : found;
}

const PLAIN_WORD = /^[\w@%+=:,./-]+$/;

/** Words a shell takes as they are, whatever is in them. */
export const shellWords = (words: string[]) =>
  words.map((word) => (PLAIN_WORD.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`)).join(" ");
