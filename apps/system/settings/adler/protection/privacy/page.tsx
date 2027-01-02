import { feed } from "@lantharos/adler/shell";
import { Button, colors, Icon, NavTile, Section, Sections, t, Tiles } from "@lantharos/kontur";
import { toggleTile } from "../../shared/controls";
import { withoutKey } from "../encryption/state";
import { Header } from "../../shared/header";
import type { Navigation } from "../../pages";
import { tint } from "../../shared/tints";
import { ComputerPicture } from "../../system/computer/computer";
import type { Trust } from "../encryption/types";
import type { Keyring, RemoteLogin } from "./types";
import { policy } from "../../shell/visibility";
import { Files } from "./files";
import { ScreenLock } from "./lock";
import { Online } from "./reports";
import { Usb } from "./usb";

const security = feed<{ trust?: Trust }>("settings.trust");
const keyring = feed<Keyring | null>("settings.keyring");
const remote = feed<RemoteLogin | null>("settings.remote");

interface Safe {
  safe?: boolean;
  title: string;
  detail: string;
  /** Secure Boot still has to be set up. */
  setup?: boolean;
}

function safety({ disk, startup, secureBoot }: Trust): Safe | null {
  if (startup.withoutKey)
    return {
      title: "settings-security-secure-boot-unfinished",
      detail: t(withoutKey(disk)),
      setup: true,
    };
  if (!disk.device) return null;
  if (!disk.encrypted)
    return { title: "settings-security-could-be-safer", detail: t("settings-security-not-encrypted-description") };
  if (disk.secureBootChanged)
    return {
      title: "settings-encryption-starts-differently",
      detail: t("settings-security-starts-differently-description", {
        action: t("settings-homes-reseal"),
        page: t("settings-users-sign-in"),
      }),
    };
  if (secureBoot === "off")
    return { title: "settings-security-could-be-safer", detail: t("settings-security-secure-boot-off-description") };
  return {
    safe: true,
    title: "settings-security-protected",
    detail: t(secureBoot === "on" ? "settings-security-encrypted-secure-boot" : "settings-security-encrypted"),
  };
}

function Safety({ open }: Pick<Navigation, "open">) {
  return () => {
    const trust = security()?.trust;
    const summary = trust && safety(trust);
    if (!summary) return null;
    const { safe, title, detail, setup } = summary;
    return (
      <Header
        mirrored
        picture={
          <ComputerPicture size={1.5}>
            <Icon
              name={safe ? "shield-check" : "shield-alert"}
              size={64}
              color={safe ? "#ffffff" : colors.warning.dark}
            />
          </ComputerPicture>
        }
        title={t(title)}
        detail={detail}
        action={setup && <Button primary label={t("settings-protection-set-up")} onClick={() => open("encryption")} />}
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
  return t("settings-passwords-protected");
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
      {visible("encryption") && <Safety open={open} />}
      <Tiles>
        {places
          .filter(({ id }) => visible(id))
          .map(({ id, icon, label, value }) => (
            <NavTile icon={icon} plate={tint("protection")} label={t(label)} value={value} onClick={() => open(id)} />
          ))}
      </Tiles>
      <Section title={t("settings-privacy-app-access")}>
        {() => (
          <Tiles columns={3} narrowest={150}>
            {toggleTile("location.enabled", "settings-apps-location", "map-pin", { tall: true })}
            {toggleTile("privacy.disable-camera", "settings-privacy-camera-allow", "camera", {
              on: false,
              off: true,
              tall: true,
              managed: !policy()!.devices.camera,
            })}
            {toggleTile("privacy.disable-microphone", "settings-privacy-microphone-allow", "mic", {
              on: false,
              off: true,
              tall: true,
              managed: !policy()!.devices.microphone,
            })}
          </Tiles>
        )}
      </Section>
      <ScreenLock openPower={visible("power") ? () => open("power") : undefined} />
      <Usb />
      <Online />
      <Files />
    </Sections>
  );
}
