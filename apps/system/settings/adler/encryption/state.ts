import { feed } from "@lantharos/adler";
import type { Trust } from "../shared/types";

export interface Disk {
  encrypted: boolean;
  canEncrypt: boolean;
  encrypting: "no" | "after-restart" | "encrypting" | "waiting";
  progress: number;
  privateHomes: boolean;
  encryptionCompliant: boolean;
  recoveryUsers: string[];
  keptHomes: { id: string; user: string; size: number }[];
  tpmUnlocks: boolean;
  unlock: string[];
  recoveryKeyStored: boolean;
  olderRecoveryKey: boolean;
  tpmRefused: boolean;
  secureBootChanged: boolean;
}

export interface Drives {
  available: boolean;
  autoUnlock: number;
  changing: { change: string | null; state: string; progress: number } | null;
}

export type StartupState = Pick<Trust, "secureBoot" | "signingKey" | "startup" | "tpm" | "antiCheat">;

interface Security {
  required: boolean;
  needsRecovery: boolean;
  error?: string;
  trust: (StartupState & { disk: Disk; drives: Drives }) | null;
}

export const security = feed<Security>("settings.trust");
