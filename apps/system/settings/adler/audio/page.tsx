import { createEffect, createMemo, displaysOn } from "@lantharos/adler";
import { Empty, Group, LinkRow, Loading, Section, Sections, SelectRow, t } from "@luft/kontur";
import { read } from "../shared/controls";
import type { Navigation } from "../pages";
import { computer } from "../shared/system";
import { AppVolumes } from "./apps";
import { choices, DeviceSection } from "./devices";
import { audio, sound } from "./state";

function Profiles() {
  const cards = createMemo(() => sound()?.cards.filter(({ profile }) => profile !== null) ?? []);
  return () =>
    cards().length > 0 && (
      <Section title={t("settings-sound-profiles")}>
        <Group>
          {cards().map(({ index, description, profile, profiles }) => (
            <SelectRow
              label={description}
              current={() => profile!}
              options={choices(profiles)}
              choose={(name) => audio("profile", { index, name })}
            />
          ))}
        </Group>
      </Section>
    );
}

export function SoundPage({ open }: Navigation) {
  const { preview } = computer();
  const ready = createMemo(() => sound() && true);
  if (!preview)
    createEffect(() => {
      if (ready()) audio("meter", { enabled: displaysOn() });
    });
  return () => {
    if (ready() === undefined) return <Loading label={t("settings-page-sound")} />;
    return (
      <Sections>
        {ready() ? (
          <>
            <DeviceSection target="output" />
            <DeviceSection target="input" />
            <AppVolumes />
          </>
        ) : (
          <Empty icon="volume-x" title={t("settings-audio-unavailable")} />
        )}
        <Group>
          <LinkRow
            label={t("settings-sound-system")}
            value={() => t(read("loudness.event-sounds") ? "settings-sound-system-on" : "settings-sound-system-off")}
            onClick={() => open("effects")}
          />
        </Group>
        {!preview && <Profiles />}
      </Sections>
    );
  };
}
