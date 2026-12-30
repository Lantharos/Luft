import { Button, Group, LinkRow, Loading, Meter, percentPoints, Row, Section, Sections, t } from "@luft/kontur";
import { Hero } from "../shared/hero";
import type { Navigation } from "../pages";
import { computer } from "../shared/system";
import { confirm, manageDrives, restart } from "../system/action";
import { Protections } from "./startup";
import { security, type Disk, type Drives } from "./state";
import { turnOn } from "./turnOn";
import { Unlocking } from "./unlocking";

const percent = (fraction: number) => percentPoints(Math.floor(fraction * 100));

function summary(disk: Disk, withoutKey: boolean) {
  const { encrypting, encrypted, privateHomes, unlock } = disk;
  const unlocks = (way: string) => unlock.includes(way);
  if (encrypting === "after-restart") return t("settings-encryption-after-restart");
  if (encrypting !== "no")
    return t(encrypting === "waiting" ? "settings-encryption-encrypting-paused" : "settings-encryption-encrypting", {
      percent: percent(disk.progress),
    });
  if (!encrypted)
    return t(disk.canEncrypt ? "settings-encryption-not-encrypted" : "settings-encryption-not-encrypted-reinstall");
  if (privateHomes) return t(unlocks("tpm") ? "settings-homes-trusted" : "settings-homes-signed-in");
  if (unlocks("tpm") && withoutKey) return t("settings-encryption-unlocks-without-secure-boot");
  if (unlocks("pin")) return t("settings-encryption-unlocks-chip-pin");
  if (unlocks("tpm")) return t("settings-encryption-unlocks-chip");
  if (unlocks("security-key")) return t("settings-encryption-unlocks-security-key");
  return t(
    unlocks("passphrase") ? "settings-encryption-unlocks-passphrase" : "settings-encryption-unlocks-recovery-key",
  );
}

function driveState({ changing, autoUnlock }: Drives) {
  if (changing) {
    const change = changing.change === "decrypt" ? "decrypting" : "encrypting";
    const paused = changing.state === "paused" ? "-paused" : "";
    return t("settings-encryption-drive-" + change + paused, { percent: percent(changing.progress) });
  }
  return autoUnlock > 0 ? t("settings-encryption-drives-auto-unlock", { count: autoUnlock }) : undefined;
}

const cancel = () =>
  confirm(
    {
      title: "settings-cancel-encryption",
      detail: "settings-encryption-after-restart",
      action: "settings-encryption-dont-encrypt",
    },
    { action: "cancel" },
  );

export function Encryption({ open, visible }: Navigation) {
  return () => {
    const state = security();
    if (!state && !computer().preview) return <Loading label={t("settings-encryption")} />;
    if (!state?.trust)
      return (
        <Hero
          title={t("settings-encryption")}
          icon="lock-keyhole"
          detail={state?.error || t("settings-protection-unavailable")}
        />
      );
    const { required, trust } = state;
    const { disk, drives } = trust;
    const { encrypted, encrypting, privateHomes } = disk;
    const waiting = encrypting === "after-restart";
    return (
      <Sections>
        <Hero
          title={t("settings-encryption")}
          icon={encrypted ? "lock-keyhole" : "lock-open"}
          detail={summary(disk, trust.startup.withoutKey)}
          action={
            waiting ? (
              <>
                {!required && <Button label={t("settings-encryption-dont-encrypt")} onClick={cancel} />}
                <Button primary label={t("settings-protection-restart")} onClick={restart} />
              </>
            ) : (
              encrypting === "no" &&
              !encrypted &&
              disk.canEncrypt && (
                <Button primary label={t("settings-encryption-turn-on")} onClick={() => turnOn(disk.tpmUnlocks)} />
              )
            )
          }
        >
          {!waiting && encrypting !== "no" && (
            <Meter label={t("settings-encryption")} fraction={() => disk.progress} />
          )}
        </Hero>
        {required && encrypted && (
          <Group>
            <Row
              icon="building-2"
              label={t(disk.encryptionCompliant ? "ui-row-managed" : "settings-encryption-pending")}
            />
          </Group>
        )}
        {encrypted && privateHomes && visible("signIn") && (
          <Group>
            <LinkRow label={t("settings-homes-title")} onClick={() => open("signIn")} />
          </Group>
        )}
        {encrypted && !privateHomes && (
          <Unlocking disk={disk} usable={trust.tpm.usable} secureBoot={trust.secureBoot === "on"} />
        )}
        {drives.available && (
          <Section title={t("settings-encryption-drives")}>
            <Group>
              <LinkRow
                label={t("settings-about-manage-drives")}
                detail={driveState(drives)}
                onClick={manageDrives}
              />
            </Group>
          </Section>
        )}
        {!computer().preview && <Protections state={trust} encrypted={encrypted} />}
      </Sections>
    );
  };
}
