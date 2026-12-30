import { feed } from "@lantharos/adler";
import { Group, NavTile, Section, Sections, t, Tiles } from "@luft/kontur";
import { toggle } from "../shared/controls";
import { Hero } from "../shared/hero";
import type { Navigation } from "../pages";
import { tint } from "../shared/tints";
import type { Keyring, RemoteLogin, Trust } from "../shared/types";
import { Cleanup, FileHistory } from "./files";
import { ScreenLock } from "./lock";
import { Reports } from "./reports";
import { Usb } from "./usb";

const security = feed<{ trust?: Trust }>("settings.trust");
const keyring = feed<Keyring | null>("settings.keyring");
const remote = feed<RemoteLogin | null>("settings.remote");

function safety({ disk, startup, secureBoot }: Trust): { safe?: boolean; title: string; detail: string } | null {
  if (startup.withoutKey)
    return {
      title: "settings-security-secure-boot-unfinished",
      detail: disk.encrypted ? "settings-secure-boot-without-key" : "settings-secure-boot-without-key-unencrypted",
    };
  if (!disk.device) return null;
  if (!disk.encrypted)
    return { title: "settings-security-could-be-safer", detail: "settings-security-not-encrypted-description" };
  if (disk.secureBootChanged)
    return {
      title: "settings-encryption-starts-differently",
      detail: "settings-security-starts-differently-description",
    };
  if (disk.tpmRefused)
    return {
      title: "settings-security-needed-recovery-key",
      detail: "settings-security-needed-recovery-key-description",
    };
  if (secureBoot === "off")
    return { title: "settings-security-could-be-safer", detail: "settings-security-secure-boot-off-description" };
  return {
    safe: true,
    title: "settings-security-protected",
    detail: secureBoot === "on" ? "settings-security-encrypted-secure-boot" : "settings-security-encrypted",
  };
}

function Safety() {
  return () => {
    const trust = security()?.trust;
    const summary = trust && safety(trust);
    if (!summary) return null;
    const { safe, title, detail } = summary;
    return (
      <Hero
        icon={safe ? "shield-check" : "shield-alert"}
        plate={safe ? "home" : "protection"}
        title={t(title)}
        detail={t(detail)}
      />
    );
  };
}

function encryptionState() {
  const disk = security()?.trust?.disk;
  return disk?.device ? t(disk.encrypted ? "settings-home-encrypted" : "settings-home-not-encrypted") : "";
}

function keyringState() {
  const state = keyring();
  if (state === undefined) return "";
  if (!state) return t("settings-passwords-not-running");
  if (state.locked) return t("settings-passwords-locked");
  const sealed = state.chip === "ready" && state.tpmSealed;
  return t(sealed ? "settings-passwords-protected-chip" : "settings-passwords-protected");
}

function remoteState() {
  const state = remote();
  if (!state) return "";
  if (!state.enabled) return t("settings-remote-login-off");
  return t(state.publicNetworks ? "settings-remote-login-on-everywhere" : "settings-remote-login-on-home");
}

const places = [
  { id: "encryption", icon: "lock-keyhole", label: "settings-encryption", value: encryptionState },
  { id: "keyring", icon: "key-round", label: "settings-passwords-title", value: keyringState },
  { id: "remote", icon: "terminal", label: "settings-remote-login", value: remoteState },
  { id: "sharing", icon: "monitor-up", label: "settings-sharing", value: undefined },
] as const;

export function Privacy({ open, visible }: Navigation) {
  return (
    <Sections>
      {visible("encryption") && <Safety />}
      <Tiles>
        {places
          .filter(({ id }) => visible(id))
          .map(({ id, icon, label, value }) => (
            <NavTile icon={icon} plate={tint("protection")} label={t(label)} value={value} onClick={() => open(id)} />
          ))}
      </Tiles>
      <Section title={t("settings-privacy-app-access")}>
        <Group>
          {toggle("location.enabled", "settings-apps-location", { icon: "map-pin" })}
          {toggle("privacy.disable-camera", "settings-privacy-camera-allow", { on: false, off: true, icon: "camera" })}
          {toggle("privacy.disable-microphone", "settings-privacy-microphone-allow", {
            on: false,
            off: true,
            icon: "mic",
          })}
        </Group>
      </Section>
      <ScreenLock openPower={visible("power") ? () => open("power") : undefined} />
      <Usb />
      <Section title={t("settings-privacy-online")}>
        <Group>{toggle("luft.online-lookups", "settings-privacy-lookups")}</Group>
      </Section>
      <Reports />
      <FileHistory />
      <Cleanup />
    </Sections>
  );
}
