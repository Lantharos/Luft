import { createMemo, feed } from "@lantharos/adler";
import { colors, Group, IconButton, percent, Section, SelectRow, SliderRow, t, ValueRow } from "@luft/kontur";
import { toggle } from "../shared/controls";
import { computer } from "../shared/system";
import type { Choice } from "../shared/types";
import { active, audio, loudest, sound, type Target } from "./state";

const DOTS = 28;
/** Quieter than this doesn’t light a dot, in powers of ten. */
const QUIETEST = 3;

export const choices = (items: Choice[]) => items.map(({ name, description }) => [name, description] as const);

const balance = (value: number) =>
  value === 0
    ? t("settings-sound-balance-center")
    : t(value < 0 ? "settings-sound-balance-left" : "settings-sound-balance-right", { share: percent(Math.abs(value)) });

interface MuteProps {
  name: () => string;
  muted: () => boolean;
  icon: string;
  mutedIcon: string;
  toggle: () => void;
}

export function Mute({ name, muted, icon, mutedIcon, toggle }: MuteProps) {
  return () => (
    <IconButton
      icon={muted() ? mutedIcon : icon}
      selected={muted}
      disabled={computer().preview}
      label={t(muted() ? "settings-sound-unmute" : "settings-sound-mute", { name: name() })}
      onClick={toggle}
    />
  );
}

/** What is being heard right now, as a row of dots. */
function Level({ target, muted }: { target: Target; muted: () => boolean }) {
  const sample = feed<[number]>("settings.level." + target);
  const lit = createMemo(() => {
    const peak = sample()?.[0] ?? 0;
    return peak > 0 && !muted() ? Math.round(DOTS * Math.max(0, 1 + Math.log10(peak) / QUIETEST)) : 0;
  });
  return (
    <view class="h-9 px-3 items-center gap-1">
      {Array.from({ length: DOTS }, (_, i) => (
        <view
          class="h-1.5 rounded-full grow"
          style={() => ({ background: i < lit() ? colors.accent : colors.selected })}
        />
      ))}
    </view>
  );
}

export function DeviceSection({ target }: { target: Target }) {
  const input = target === "input";
  const { preview } = computer();
  const current = createMemo(() => active(target));
  const index = createMemo(() => current()?.index);
  const items = createMemo(() => (input ? sound()?.inputs : sound()?.outputs) ?? []);
  const muted = createMemo(() => !!current()?.muted);
  return () =>
    index() !== undefined && (
      <Section title={t(input ? "settings-sound-input" : "settings-sound-output")}>
        <Group>
          {() => {
            const label = t("settings-sound-device");
            return items().length > 1 && !preview ? (
              <SelectRow
                label={label}
                current={() => current()!.name}
                options={choices(items())}
                choose={(name) => audio("default", { target, name })}
              />
            ) : (
              <ValueRow label={label} value={() => current()!.description} />
            );
          }}
          {() => {
            const { ports, port } = current()!;
            return (
              ports.length > 1 &&
              port !== null &&
              !preview && (
                <SelectRow
                  label={t("settings-sound-connection")}
                  current={() => port}
                  options={choices(ports)}
                  choose={(name) => audio("port", { target, index: index(), name })}
                />
              )
            );
          }}
          {() => (
            <SliderRow
              label={t(input ? "settings-sound-input-level" : "settings-sound-volume")}
              leading={
                <Mute
                  name={() => current()!.description}
                  muted={muted}
                  icon={input ? "mic" : "volume-2"}
                  mutedIcon={input ? "mic-off" : "volume-x"}
                  toggle={() => audio("mute", { target, index: index(), muted: !muted() })}
                />
              }
              current={() => current()?.volume ?? 0}
              apply={(volume) => audio("volume", { target, index: index(), volume })}
              max={input ? 1 : loudest()}
              disabled={() => preview || muted()}
              format={percent}
            />
          )}
          <Level target={target} muted={muted} />
          {!input && (
            <>
              {() =>
                current()!.balance !== null && (
                  <SliderRow
                    label={t("settings-sound-balance")}
                    min={-1}
                    step={0.05}
                    current={() => current()?.balance ?? 0}
                    apply={(value) => audio("balance", { index: index(), balance: value })}
                    disabled={() => preview}
                    format={balance}
                  />
                )
              }
              {toggle("loudness.allow-volume-above-100-percent", "settings-sound-louder", {
                detail: t("settings-sound-louder-description"),
              })}
            </>
          )}
        </Group>
      </Section>
    );
}
