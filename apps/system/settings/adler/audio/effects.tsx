import { feed } from "@lantharos/adler";
import { Group, IconButton, LinkRow, Section, Sections, SwitchRow, t } from "@luft/kontur";
import { run } from "../shared/bridge";
import { change, read, slide, toggle } from "../shared/controls";
import type { Navigation } from "../pages";
import { computer } from "../shared/system";

const kinds = [
  ["notifications", "notifications", "message-new-instant"],
  ["devices", "devices", "device-added"],
  ["volume-feedback", "volume", "audio-volume-change"],
  ["screenshots", "screenshots", "screen-capture"],
  ["recording", "recording", "recording-started"],
  ["sign-in", "sign-in", "desktop-login"],
  ["keyboard", "keyboard", "keyboard-tap"],
] as const;

const settings = feed<{ custom: Record<string, string> }>("sounds");
export const customSounds = () => settings()!.custom;

export function Play({ sound, label }: { sound: string; label: string }) {
  return (
    <IconButton icon="play" label={label} disabled={computer().preview} onClick={() => run("play", { name: sound })} />
  );
}

function Kinds() {
  return (
    <Section title={t("settings-sound-kinds")}>
      <Group>
        {kinds.map(([key, name, sound]) => {
          const id = "settings-sound-kind-" + name;
          const path = "sounds." + key;
          return (
            <SwitchRow
              label={t(id)}
              checked={() => read<boolean>(path)}
              onChange={(on) => change({ [path]: on })}
            >
              <Play sound={sound} label={t(id + ".preview")} />
            </SwitchRow>
          );
        })}
      </Group>
    </Section>
  );
}

export function Effects({ open, visible }: Navigation) {
  const on = () => read<boolean>("loudness.event-sounds");
  const customized = () => {
    const count = Object.keys(customSounds()).length;
    return count ? t("settings-sound-custom-count", { count }) : "";
  };
  return (
    <Sections>
      <Group>
        {toggle("loudness.event-sounds", "settings-sound-system")}
        {() =>
          on() && (
            <>
              {slide("sounds.volume", "settings-sound-volume", { min: 0, max: 1 })}
              {visible("custom") && (
                <LinkRow label={t("settings-sound-custom")} value={customized} onClick={() => open("custom")} />
              )}
              {() =>
                visible("notificationSounds") &&
                read("sounds.notifications") && (
                  <LinkRow label={t("settings-sound-notification-apps")} onClick={() => open("notificationSounds")} />
                )
              }
            </>
          )
        }
      </Group>
      {() => on() && <Kinds />}
      <Group>
        {toggle("notifications.show-banners", "settings-home-do-not-disturb", { on: false, off: true })}
      </Group>
    </Sections>
  );
}
