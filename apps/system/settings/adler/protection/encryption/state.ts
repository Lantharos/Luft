import { feed } from "@lantharos/adler/shell";
import type { Trust } from "./types";
import { policy } from "../../shell/visibility";

export type Disk = Trust["disk"];

interface Security {
  error?: string;
  trust: Trust | null;
}

export const security = feed<Security>("settings.trust");

/** Whether an organization requires recovery keys. */
export function needsRecovery() {
  const rules = policy()!.encryption;
  return rules["recovery-key-required"] || rules["trusted-startup-required"];
}

/** What starting without Luft’s key means for whoever signs in. */
export const withoutKey = ({ trusted }: Disk) =>
  trusted ? "settings-secure-boot-without-key" : "settings-secure-boot-without-key-unencrypted";
