import { percent, t } from "@lantharos/kontur";
import type { DriveEncryption } from "../../state/types.ts";

export const changing = (encryption: DriveEncryption | null) => !!encryption?.change;
export const advancing = (encryption: DriveEncryption | null) =>
  encryption?.state === "encrypting" || encryption?.state === "decrypting";

/** How encrypting goes, in a few words. */
export function brief({ state, change, progress }: DriveEncryption) {
  const which = { change: change ?? "encrypt" };
  if (state === "paused") return t("disks-encryption-row-paused", which);
  if (state === "waiting") return t("disks-encryption-row-waiting", which);
  return t("disks-encryption-row-running", { ...which, progress: percent(progress) });
}

/** How encrypting goes, and how long it still takes. */
export function progressSentence({ state, progress: share, remaining }: DriveEncryption) {
  const progress = percent(share);
  if (state === "paused") return t("disks-encryption-paused", { progress });
  if (state === "waiting") return t("disks-encryption-waiting", { progress });
  if (!remaining) return t("disks-encryption-progress", { progress });
  if (remaining < 60) return t("disks-encryption-progress-seconds", { progress });
  const minutes = Math.round(remaining / 60);
  if (minutes < 60) return t("disks-encryption-progress-minutes", { progress, count: minutes });
  return t("disks-encryption-progress-hours", { progress, count: Math.round(minutes / 60) });
}
