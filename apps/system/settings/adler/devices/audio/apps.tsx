import { createMemo, untrack } from "@lantharos/adler";
import { apps } from "@lantharos/adler/shell";
import { AppIcon, MenuButton, percent, Section, SliderTile, t, Tiles } from "@lantharos/kontur";
import { computer, moveAppSound, setMuted, setVolume, sound } from "../../commands";
import { Mute } from "./devices";
import { loudest } from "./state";

function AppVolume({ index }: { index: number }) {
  const { preview } = computer();
  const app = createMemo(() => sound()?.apps.find((app) => app.index === index));
  const outputs = createMemo(() => sound()?.outputs ?? []);
  const name = untrack(app)!.name;
  const muted = () => !!app()?.muted;
  return () => (
    <SliderTile
      label={name}
      leading={<AppIcon src={() => apps().find((app) => app.name === name)?.icon} size={28} />}
      before={
        <Mute
          name={() => name}
          muted={muted}
          icon="volume-2"
          mutedIcon="volume-x"
          toggle={() => void setMuted("app", index, !muted())}
        />
      }
      trailing={() =>
        outputs().length > 1 &&
        !preview && (
          <MenuButton
            icon="speaker"
            label={t("settings-sound-app-output", { app: name })}
            groups={() => [
              outputs().map((output) => ({
                label: output.description,
                checked: output.index === app()?.output,
                onClick: () => void moveAppSound(index, output.index),
              })),
            ]}
          />
        )
      }
      value={() => app()?.volume ?? 0}
      onChange={(volume) => void setVolume("app", index, volume)}
      max={loudest()}
      disabled={() => preview || muted()}
      format={percent}
    />
  );
}

/** How loud each app that’s playing is, and where it plays. */
export function AppVolumes() {
  const playing = createMemo(() =>
    sound()
      ?.apps.map(({ index }) => index)
      .join(" "),
  );
  return () =>
    playing() && (
      <Section title={t("settings-sound-apps")}>
        <Tiles fill>
          {playing()!
            .split(" ")
            .map((index) => (
              <AppVolume index={Number(index)} />
            ))}
        </Tiles>
      </Section>
    );
}
