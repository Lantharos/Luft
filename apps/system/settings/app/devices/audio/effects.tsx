import { IconButton, NavTile, percent, Section, Sections, t, Tiles } from "@lantharos/kontur";
import { computer, playSound } from "../../commands";
import type { Navigation } from "../../pages";
import { slideTile, toggleTile } from "../../shared/controls";
import { read } from "../../shared/settings";

const kinds = [
  ["notifications", "notifications", "message-new-instant", "bell"],
  ["devices", "devices", "device-added", "usb"],
  ["volume-feedback", "volume", "audio-volume-change", "volume-2"],
  ["screenshots", "screenshots", "screen-capture", "camera"],
  ["recording", "recording", "recording-started", "video"],
  ["sign-in", "sign-in", "desktop-login", "log-in"],
  ["keyboard", "keyboard", "keyboard-tap", "keyboard"],
] as const;

/** The files that play instead of sounds of the system. */
export const customSounds = () => read("sounds.custom");

export function Play({ sound, label }: { sound: string; label: string }) {
  return <IconButton icon="play" label={label} disabled={computer().preview} onClick={() => void playSound(sound)} />;
}

function Kinds() {
  return (
    <Section title={t("settings-sound-kinds")}>
      <Tiles columns={4} narrowest={150}>
        {kinds.map(([key, name, sound, icon]) => {
          const id = `settings-sound-kind-${name}` as const;
          return toggleTile(`sounds.${key}`, id, icon, {
            tall: true,
            action: <Play sound={sound} label={t(`${id}.preview`)} />,
          });
        })}
      </Tiles>
    </Section>
  );
}

export function Effects({ open, visible }: Navigation) {
  const on = () => read("loudness.event-sounds");
  const customized = () => {
    const count = Object.keys(customSounds()).length;
    return count > 0 && t("settings-sound-custom-count", { count });
  };
  return (
    <Sections>
      {() => (
        <Tiles fill>
          {toggleTile("loudness.event-sounds", "settings-sound-system", "volume-2")}
          {toggleTile("notifications.show-banners", "settings-home-do-not-disturb", "bell-off", {
            on: false,
            off: true,
          })}
          {on() && slideTile("sounds.volume", "settings-sound-volume", { min: 0, max: 1, format: percent })}
          {on() && visible("custom") && (
            <NavTile
              icon="music"
              label={t("settings-sound-custom")}
              value={customized}
              onClick={() => open("custom")}
            />
          )}
          {on() && visible("notificationSounds") && read("sounds.notifications") && (
            <NavTile
              icon="bell"
              label={t("settings-sound-notification-apps")}
              onClick={() => open("notificationSounds")}
            />
          )}
        </Tiles>
      )}
      {() => on() && <Kinds />}
    </Sections>
  );
}
