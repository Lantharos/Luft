import { createMemo, feed } from "@lantharos/adler";
import { colors, Icon, IconButton, MenuButton, percent, Slider, SliderTile, t, type MenuItem } from "@luft/kontur";
import { computer } from "../shared/system";
import { tint } from "../shared/tints";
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
  return (
    <view style={{ margin: [0, 0, 0, -8] }}>
      {() => (
        <IconButton
          icon={muted() ? mutedIcon : icon}
          selected={muted}
          disabled={computer().preview}
          label={t(muted() ? "settings-sound-unmute" : "settings-sound-mute", { name: name() })}
          onClick={toggle}
        />
      )}
    </view>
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
    <view class="h-10 items-center gap-1">
      {Array.from({ length: DOTS }, (_, i) => (
        <view
          class="h-1.5 rounded-full grow"
          style={() => ({ background: i < lit() ? colors.accent : colors.selected })}
        />
      ))}
    </view>
  );
}

/** What sound plays on or comes in through, and how loud it is. */
export function DeviceTile({ target }: { target: Target }) {
  const input = target === "input";
  const { preview } = computer();
  const current = createMemo(() => active(target));
  const muted = createMemo(() => !!current()?.muted);
  const kind = t(input ? "settings-sound-input" : "settings-sound-output");
  const groups = (): MenuItem[][] => {
    const { index, name, port, ports } = current()!;
    const devices = (input ? sound()?.inputs : sound()?.outputs) ?? [];
    const pick = (items: Choice[], chosen: string | null, choose: (name: string) => void) =>
      items.length > 1
        ? [items.map(({ name, description }) => ({ label: description, checked: name === chosen, run: () => choose(name) }))]
        : [];
    return [
      ...pick(devices, name, (name) => audio("default", { target, name })),
      ...pick(ports, port, (name) => audio("port", { target, index, name })),
    ];
  };
  return (
    <view class="grow flex-col gap-3 p-4 pb-3 rounded-group bg-raised">
      <view class="items-center gap-3">
        <view class="size-10 shrink-0 items-center justify-center rounded-row" style={{ background: tint("devices") }}>
          <Icon name={input ? "mic" : "speaker"} size={22} color="#ffffff" />
        </view>
        <view class="grow min-w-0 flex-col gap-0.5">
          <view class="text-label font-semibold truncate">{() => current()?.description}</view>
          <view class="text-caption text-muted">{kind}</view>
        </view>
        {() => current() && !preview && groups().length > 0 && <MenuButton icon="chevrons-up-down" label={kind} groups={groups} />}
      </view>
      <Level target={target} muted={muted} />
      <view class="items-center gap-2">
        <Mute
          name={() => current()?.description ?? ""}
          muted={muted}
          icon={input ? "mic" : "volume-2"}
          mutedIcon={input ? "mic-off" : "volume-x"}
          toggle={() => audio("mute", { target, index: current()!.index, muted: !muted() })}
        />
        {() => (
          <Slider
            label={t(input ? "settings-sound-input-level" : "settings-sound-volume")}
            current={() => current()?.volume ?? 0}
            apply={(volume) => audio("volume", { target, index: current()!.index, volume })}
            max={input ? 1 : loudest()}
            disabled={() => preview || muted()}
          />
        )}
        <view class="shrink-0 justify-end text-body text-muted tabular-nums" style={{ minWidth: 44 }}>
          {() => percent(current()?.volume ?? 0)}
        </view>
      </view>
    </view>
  );
}

/** Which side is louder. */
export function Balance() {
  return (
    <SliderTile
      label={t("settings-sound-balance")}
      min={-1}
      step={0.05}
      current={() => active("output")?.balance ?? 0}
      apply={(value) => audio("balance", { index: active("output")!.index, balance: value })}
      disabled={() => computer().preview}
      format={balance}
    />
  );
}
