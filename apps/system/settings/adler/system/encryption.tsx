import { startupControls, type StartupState } from "./startup";
import type { Navigation } from "../pages";
import { turnOn, unlocking } from "./unlocking";
import { feed } from "@lantharos/adler";
import { colors, Button, Spinner, t, percentPoints } from "@luft/porcelain";
import { Group, heading } from "../controls";
import { computer, Feature, jump } from "../sections/shared";
import { confirm, perform } from "./action";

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
interface Security {
  required: boolean;
  needsRecovery: boolean;
  error?: string;
  trust:
    | (StartupState & {
        disk: Disk;
        drives: {
          available: boolean;
          autoUnlock: number;
          changing: { change: string | null; state: string; progress: number } | null;
        };
      })
    | null;
}
export const security = feed<Security>("settings.trust");
function summary(disk: Disk, withoutKey: boolean) {
  if (disk.encrypting === "after-restart") return t("settings-encryption-after-restart");
  if (disk.encrypting !== "no")
    return t(
      disk.encrypting === "waiting" ? "settings-encryption-encrypting-paused" : "settings-encryption-encrypting",
      {
        percent: percentPoints(Math.floor(disk.progress * 100)),
      },
    );
  if (!disk.encrypted)
    return t(disk.canEncrypt ? "settings-encryption-not-encrypted" : "settings-encryption-not-encrypted-reinstall");
  if (disk.privateHomes) return t(disk.unlock.includes("tpm") ? "settings-homes-trusted" : "settings-homes-signed-in");
  if (disk.unlock.includes("tpm") && withoutKey) return t("settings-encryption-unlocks-without-secure-boot");
  if (disk.unlock.includes("pin")) return t("settings-encryption-unlocks-chip-pin");
  if (disk.unlock.includes("tpm")) return t("settings-encryption-unlocks-chip");
  if (disk.unlock.includes("security-key")) return t("settings-encryption-unlocks-security-key");
  return t(
    disk.unlock.includes("passphrase")
      ? "settings-encryption-unlocks-passphrase"
      : "settings-encryption-unlocks-recovery-key",
  );
}
export function Encryption({ open, visible }: Navigation) {
  return () => {
    const state = security();
    if (!state && !computer().preview) return <Spinner />;
    if (!state?.trust)
      return (
        <Feature
          title={t("settings-encryption")}
          icon="lock-keyhole"
          description={state?.error || t("settings-protection-unavailable")}
        />
      );
    const { disk, drives } = state.trust;
    return (
      <>
        <Feature
          title={t("settings-encryption")}
          icon={disk.encrypted ? "lock-keyhole" : "lock-open"}
          description={summary(disk, state.trust.startup.withoutKey)}
        >
          {disk.encrypting === "no" && !disk.encrypted && disk.canEncrypt && (
            <Button primary label={t("settings-encryption-turn-on")} onClick={() => turnOn(disk.tpmUnlocks)} />
          )}
          {disk.encrypting === "after-restart" && (
            <Button
              primary
              label={t("settings-protection-restart")}
              onClick={() =>
                confirm("settings-restart", "settings-restart-description", "settings-protection-restart", {
                  action: "restart",
                })
              }
            />
          )}
        </Feature>
        {state.required && disk.encrypted && (
          <view class="text-sm text-muted">
            {t(disk.encryptionCompliant ? "ui-row-managed" : "settings-encryption-pending")}
          </view>
        )}
        {!state.required && disk.encrypting === "after-restart" && (
          <Group>
            {jump(t("settings-encryption-dont-encrypt"), () =>
              confirm(
                "settings-cancel-encryption",
                "settings-encryption-after-restart",
                "settings-encryption-dont-encrypt",
                {
                  action: "cancel",
                },
              ),
            )}
          </Group>
        )}
        {(disk.encrypting === "encrypting" || disk.encrypting === "waiting") && (
          <view class="h-2 rounded-full bg-recess my-3 overflow-hidden">
            <view class="rounded-full" style={{ background: colors.accent, width: `${disk.progress * 100}%` }} />
          </view>
        )}
        {disk.encrypted && disk.privateHomes && visible("signIn") && (
          <Group>{jump(t("settings-homes-title"), () => open("signIn"))}</Group>
        )}
        {disk.encrypted &&
          !disk.privateHomes &&
          unlocking(disk, state.trust.tpm.usable, state.trust.secureBoot === "on")}
        {drives.available && (
          <>
            {heading("settings-encryption-drives")}
            <Group>
              {jump(
                t("settings-about-manage-drives"),
                () => perform("settings-about-manage-drives", { action: "disks" }),
                drives.changing
                  ? t(
                      "settings-encryption-drive-" +
                        (drives.changing.change === "decrypt" ? "decrypting" : "encrypting") +
                        (drives.changing.state === "paused" ? "-paused" : ""),
                      { percent: percentPoints(Math.floor(drives.changing.progress * 100)) },
                    )
                  : drives.autoUnlock > 0
                    ? t("settings-encryption-drives-auto-unlock", { count: drives.autoUnlock })
                    : "",
              )}
            </Group>
          </>
        )}
        {!computer().preview && startupControls(state.trust, disk.encrypted)}
      </>
    );
  };
}
