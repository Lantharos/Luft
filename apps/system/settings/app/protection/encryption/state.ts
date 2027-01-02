import { policy, type Trust } from "../../commands";

export type Disk = Trust["disk"];

/** Whether an organization requires recovery keys. */
export function needsRecovery() {
  const rules = policy().encryption;
  return rules["recovery-key-required"] || rules["trusted-startup-required"];
}

/** What starting without Luft’s key means for whoever signs in. */
export const withoutKey = ({ trusted }: Disk) =>
  trusted ? "settings-secure-boot-without-key" : "settings-secure-boot-without-key-unencrypted";
