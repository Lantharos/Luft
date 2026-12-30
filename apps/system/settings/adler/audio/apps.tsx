import { createMemo, For } from "@lantharos/adler";
import { Group, MenuButton, percent, Section, SliderRow, t } from "@luft/kontur";
import { computer } from "../shared/system";
import { Mute } from "./devices";
import { audio, loudest, sound } from "./state";

/** How loud each app that’s playing is, and where it plays. */
export function AppVolumes() {
  const { preview } = computer();
  const playing = createMemo(() => sound()?.apps ?? []);
  const outputs = createMemo(() => sound()?.outputs ?? []);
  const any = createMemo(() => playing().length > 0);
  return () =>
    any() && (
      <Section title={t("settings-sound-apps")}>
        <Group>
          <For each={playing} by={({ index }) => index}>
            {(app) => {
              const { index, name } = app();
              return () => (
                <SliderRow
                  label={name}
                  leading={
                    <Mute
                      name={() => name}
                      muted={() => app().muted}
                      icon="volume-2"
                      mutedIcon="volume-x"
                      toggle={() => audio("mute", { target: "app", index, muted: !app().muted })}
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
                            checked: output.index === app().output,
                            run: () => audio("output", { index, output: output.index }),
                          })),
                        ]}
                      />
                    )
                  }
                  current={() => app().volume}
                  apply={(volume) => audio("volume", { target: "app", index, volume })}
                  max={loudest()}
                  disabled={() => preview || app().muted}
                  format={percent}
                />
              );
            }}
          </For>
        </Group>
      </Section>
    );
}
