import { createEffect, createMemo } from "@lantharos/adler";
import { displaysOn } from "@lantharos/adler/shell";
import { Empty, Loading, NavTile, Section, Sections, SelectTile, Spread, t, Tiles } from "@lantharos/kontur";
import { read, toggleTile } from "../../shared/controls";
import type { Navigation } from "../../pages";
import { computer } from "../../shared/system";
import { tint } from "../../shared/tints";
import { AppVolumes } from "./apps";
import { Balance, choices, DeviceTile } from "./devices";
import { active, audio, sound, type Target } from "./state";

function Profiles() {
  const cards = createMemo(() => sound()?.cards.filter(({ profile }) => profile !== null) ?? []);
  return () =>
    cards().length > 0 && (
      <Section title={t("settings-sound-profiles")}>
        <Tiles fill>
          {cards().map(({ index, description, profile, profiles }) => (
            <SelectTile
              icon="settings-2"
              label={description}
              value={() => profile!}
              options={choices(profiles)}
              onChange={(name) => audio("profile", { index, name })}
            />
          ))}
        </Tiles>
      </Section>
    );
}

function Devices({ open }: Pick<Navigation, "open">) {
  const present = createMemo(() => (["output", "input"] as Target[]).filter(active).join(" "));
  const balanced = createMemo(() => typeof active("output")?.balance === "number");
  return (
    <view class="flex-col gap-2">
      {() => {
        const [first, second] = present().split(" ") as [Target | "", Target?];
        if (!first) return;
        return second ? (
          <Spread share={0.6}>
            <DeviceTile target={first} />
            <DeviceTile target={second} />
          </Spread>
        ) : (
          <DeviceTile target={first} />
        );
      }}
      {() => (
        <Tiles columns={balanced() ? 3 : 2} fill>
          {balanced() && <Balance />}
          {toggleTile("loudness.allow-volume-above-100-percent", "settings-sound-louder", "volume-2", {
            detail: t("settings-sound-louder-description"),
          })}
          <NavTile
            icon="bell"
            plate={tint("devices")}
            label={t("settings-sound-system")}
            value={() => t(read("loudness.event-sounds") ? "settings-sound-system-on" : "settings-sound-system-off")}
            onClick={() => open("effects")}
          />
        </Tiles>
      )}
    </view>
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
    if (!ready()) return <Empty icon="volume-x" title={t("settings-audio-unavailable")} />;
    return (
      <Sections>
        <Devices open={open} />
        <AppVolumes />
        {!preview && <Profiles />}
      </Sections>
    );
  };
}
