export type Kind = "luft" | "windows" | "disc";
export type State = "preparing" | "off" | "starting" | "running" | "paused" | "asleep";

export interface Snapshot {
  id: string;
  name: string;
  picture: string;
}

/** How much of the computer a machine can take. Nothing set means all of it. */
export interface Limits {
  memory: number | null;
  reserved: boolean;
  processors: number | null;
}

export interface Machine {
  id: string;
  name: string;
  kind: Kind;
  state: State;
  /** What its screen shows, or showed last. */
  picture: string;
  /** The agent it was made by. */
  agent?: string;
  /** What the agent is running in it. */
  activity?: string;
  account: boolean;
  limits: Limits;
  usage: { processors: number; memory: number };
  disk: { used: number; size: number };
  fresh: boolean;
  seamless: boolean;
  accelerated: boolean;
  snapshots: Snapshot[];
  /** How far along its installation is. */
  preparing?: number;
}

export interface Host {
  processors: number;
  /** In gigabytes. */
  memory: number;
}
