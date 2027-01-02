import { batch, chooseFolder, createSignal } from "@lantharos/adler";
import { Button, Group, IconButton, Row, Section, Sections, t } from "@lantharos/kontur";
import { chooseSound, computer, resetSound, resetSounds, type SoundSet, useSoundSet } from "../../commands";
import { SOUND_GROUPS, type SoundEntry } from "./catalog";
import { customSounds, Play } from "./effects";

const SET = "set";

function describe({ used, skipped }: SoundSet) {
  return [
    t("settings-sound-set-used", { count: used }),
    skipped.length > 0 && t("settings-sound-set-skipped", { files: skipped.join(", ") }),
  ]
    .filter(Boolean)
    .join(" ");
}

export function CustomSounds() {
  const [busy, setBusy] = createSignal("");
  const [result, setResult] = createSignal("");
  const [failure, setFailure] = createSignal<{ name: string; message: string } | null>(null);
  const disabled = () => computer().preview || !!busy();
  const problem = (name: string) => () => failure()?.name === name && failure()!.message;
  const act = async (name: string, work: () => Promise<SoundSet | null | void>) => {
    batch(() => {
      setBusy(name);
      setResult("");
      setFailure(null);
    });
    try {
      const set = await work();
      if (set) setResult(describe(set));
    } catch (error) {
      setFailure({ name, message: (error as Error).message });
    } finally {
      setBusy("");
    }
  };
  const row = ({ name, title }: SoundEntry) => {
    const sound = t(title);
    const file = () => customSounds()[name];
    return (
      <Row label={sound} detail={() => file()?.split("/").pop()} problem={problem(name)}>
        {() =>
          file() && (
            <IconButton
              icon="rotate-ccw"
              label={t("settings-sound-reset", { sound })}
              disabled={disabled}
              onClick={() => void act(name, () => resetSound(name))}
            />
          )
        }
        <Play sound={name} label={t("settings-sound-play", { sound })} />
        <Button
          label={t("settings-sound-choose")}
          disabled={disabled}
          busy={() => busy() === name}
          onClick={() => void act(name, () => chooseSound(name))}
        />
      </Row>
    );
  };
  return (
    <Sections>
      <Group>
        <Row
          label={t("settings-sound-set-folder")}
          detail={() => result() || t("settings-sound-set-folder-description")}
          problem={problem(SET)}
        >
          {() =>
            Object.keys(customSounds()).length > 0 && (
              <Button
                label={t("settings-sound-reset-all")}
                disabled={disabled}
                onClick={() => void act(SET, resetSounds)}
              />
            )
          }
          <Button
            label={t("settings-sound-set-choose")}
            disabled={disabled}
            busy={() => busy() === SET}
            onClick={() =>
              void act(SET, async () => {
                const folder = await chooseFolder({ title: t("settings-sound-set-choose-title") });
                if (!folder) return null;
                return useSoundSet(
                  folder,
                  SOUND_GROUPS.flatMap(({ sounds }) => sounds.map(({ name }) => name)),
                );
              })
            }
          />
        </Row>
      </Group>
      {SOUND_GROUPS.map(({ title, sounds }) => (
        <Section title={t(title)}>
          <Group>{sounds.map(row)}</Group>
        </Section>
      ))}
    </Sections>
  );
}
