export type Kind = "luft" | "windows" | "disc";
export type State = "preparing" | "off" | "starting" | "running" | "paused" | "saving" | "asleep" | "stopping";

export interface Snapshot {
  id: string;
  name: string;
}

export type Memory = { kind: "shared" } | { kind: "capped" | "reserved"; mb: number };

/** How much of the computer a machine can take. */
export interface Limits {
  memory: Memory;
  processors: number | null;
}

export interface Machine {
  id: string;
  name: string;
  kind: Kind;
  state: State;
  origin: { kind: "you" } | { kind: "agent"; name: string };
  /** What an agent is running in it. */
  activity: string | null;
  limits: Limits;
  /** In bytes, and in whole processors. */
  usage: { memory: number; processors: number } | null;
  /** In bytes. */
  disk: { used: number; size: number };
  graphics: "standard" | "accelerated";
  fresh: boolean;
  seamless: boolean;
  snapshots: Snapshot[];
  preparing: { step: "downloading" | "installing" | "warming"; fraction: number | null } | null;
  /** What went wrong last. */
  problem: string | null;
  account: object | null;
}

export type Change = Partial<Pick<Machine, "name" | "limits" | "fresh" | "seamless">>;

export interface NewMachine {
  kind: Kind;
  image: string | null;
  disc: string | null;
  graphics: Machine["graphics"];
  fresh: boolean;
}

export interface Host {
  processors: number;
  memoryMb: number;
  /** Luft images built on this computer, newest first. */
  images: string[];
  /** Whether machines can get its graphics card. */
  graphics: boolean;
}
