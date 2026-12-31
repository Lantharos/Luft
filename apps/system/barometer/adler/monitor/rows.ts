import type { ProcessEntry } from "./types.ts";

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
