import { Empty, Loading, NavTile, percentPoints, Section, Sections, t } from "@lantharos/kontur";
import { computer, openDisks, security, type Trust } from "../../commands";
import type { Navigation } from "../../pages";
import { Header } from "../../shared/header";
import { Drive } from "./drive";
import { Protections } from "./startup";
import { needsRecovery } from "./state";

const percent = (fraction: number) => percentPoints(Math.floor(fraction * 100));

function driveState({ changing, autoUnlock }: Trust["drives"]) {
  if (changing) {
    const change = changing.change === "decrypt" ? "decrypting" : "encrypting";
    const key = `settings-encryption-drive-${change}` as const;
    return t(changing.state === "paused" ? `${key}-paused` : key, { percent: percent(changing.progress) });
  }
  return autoUnlock > 0 ? t("settings-encryption-drives-auto-unlock", { count: autoUnlock }) : undefined;
}

export function Encryption({ open, visible }: Navigation) {
  return () => {
    const state = security();
    if (!state && !computer().preview) return <Loading label={t("settings-encryption")} />;
    if (!state?.trust)
      return <Empty icon="lock-keyhole" title={state?.error || t("settings-protection-unavailable")} />;
    const { trust } = state;
    const { disk, drives } = trust;
    const { encrypted, trusted } = disk;
    return (
      <Sections>
        <Drive locked={encrypted}>
          <Header
            title={t(encrypted ? "settings-home-encrypted" : "settings-home-not-encrypted")}
            detail={encrypted && t(trusted ? "settings-homes-trusted" : "settings-homes-signed-in")}
          />
        </Drive>
        {needsRecovery() && encrypted && (
          <NavTile
            icon="building-2"
            label={t(disk.encryptionCompliant ? "ui-row-managed" : "settings-encryption-pending")}
          />
        )}
        {encrypted && visible("signIn") && (
          <NavTile icon="key-round" label={t("settings-homes-title")} onClick={() => open("signIn")} />
        )}
        {drives.available && (
          <Section title={t("settings-encryption-drives")}>
            <NavTile
              icon="hard-drive"
              label={t("settings-about-manage-drives")}
              value={driveState(drives)}
              onClick={() => void openDisks()}
            />
          </Section>
        )}
        {!computer().preview && <Protections trust={trust} />}
      </Sections>
    );
  };
}
