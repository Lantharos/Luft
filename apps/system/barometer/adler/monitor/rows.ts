import type { ProcessEntry } from "../commands.ts";

export interface Usage {
  cpu: number;
  memory: number;
  read: number;
  write: number;
  gpu: number;
  vram: number;
  encoder: number;
  decoder: number;
  nice: number;
  state: string;
  threads: number;
  userTime: number;
  systemTime: number;
  readTotal: number;
  writeTotal: number;
}

export interface Process extends ProcessEntry, Usage {}

const FIELDS = 16;

/** What processes use, from the numbers that arrive one process after the other. */
export function decode(rows: number[], known: ReadonlyMap<number, ProcessEntry>): Process[] {
  const all: Process[] = [];
  for (let at = 0; at < rows.length; at += FIELDS) {
    const entry = known.get(rows[at]!);
    if (!entry) continue;
    all.push({
      ...entry,
      cpu: rows[at + 1]!,
      memory: rows[at + 2]!,
      read: rows[at + 3]!,
      write: rows[at + 4]!,
      gpu: rows[at + 5]!,
      vram: rows[at + 6]!,
      encoder: rows[at + 7]!,
      decoder: rows[at + 8]!,
      nice: rows[at + 9]!,
      state: String.fromCharCode(rows[at + 10]!),
      threads: rows[at + 11]!,
      userTime: rows[at + 12]!,
      systemTime: rows[at + 13]!,
      readTotal: rows[at + 14]!,
      writeTotal: rows[at + 15]!,
    });
  }
  return all;
}
