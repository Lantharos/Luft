import { feed } from "@lantharos/adler";
import type { Trust } from "../shared/types";

export type Disk = Trust["disk"];

interface Security {
  /** This computer’s organization requires recovery keys. */
  needsRecovery: boolean;
  error?: string;
  trust: Trust | null;
}

export const security = feed<Security>("settings.trust");

/** What starting without Luft’s key means for whoever signs in. */
export const withoutKey = ({ trusted }: Disk) =>
  trusted ? "settings-secure-boot-without-key" : "settings-secure-boot-without-key-unencrypted";
