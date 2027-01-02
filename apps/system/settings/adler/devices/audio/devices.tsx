import { createEffect, createMemo, createSignal, tw } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { colors, Icon, IconButton, MenuButton, percent, Slider, SliderTile, t, type IconName, type MenuItem } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { computer } from "../../shared/system";
import type { Choice } from "./types";
import { active, audio, loudest, sound, type Target } from "./state";

const MOMENTS = 36;
const WAVE = 88;
/** What a bar is while there’s nothing to hear. */
const DOT = 6;
/** Quieter than this counts as silence, in powers of ten. */
const QUIETEST = 3;

export const choices = (items: Choice[]) => items.map(({ name, description }) => [name, description] as const);

const balance = (value: number) =>
  value === 0
    ? t("settings-sound-balance-center")
    : t(value < 0 ? "settings-sound-balance-left" : "settings-sound-balance-right", { share: percent(Math.abs(value)) });

interface MuteProps {
  name: () => string;
  muted: () => boolean;
  icon: IconName;
  mutedIcon: IconName;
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

/** How loud it is right now, from nothing to as loud as it gets. */
function createLevel(target: Target, muted: () => boolean) {
  const sample = feed<[number]>("settings.level." + target);
  return () => {
    const peak = sample()?.[0] ?? 0;
    return peak > 0 && !muted() ? Math.min(1, Math.max(0, 1 + Math.log10(peak) / QUIETEST)) : 0;
  };
}

/** What has been playing over the last moments. */
function Waveform({ muted }: { muted: () => boolean }) {
  const level = createLevel("output", muted);
  const [heard, hear] = createSignal<number[]>(Array(MOMENTS).fill(0));
  createEffect(() => {
    const now = level();
    hear((before) => [...before.slice(1), now]);
  });
  return (
    <view class="grow gap-1 items-center" style={{ minHeight: WAVE + 12 }}>
      {Array.from({ length: MOMENTS }, (_, i) => (
        <view class="grow w-0 flex-col">
          {[1, -1].map((side) => (
            <view class="overflow-hidden" style={{ height: WAVE / 2 }}>
              <view
                class="absolute w-full rounded-full"
                style={() => {
                  const loud = heard()[i]!;
                  const reach = (DOT + loud * (WAVE - DOT)) / 2;
                  return {
                    height: WAVE,
                    y: side > 0 ? WAVE / 2 - reach : reach - WAVE,
                    background: loud ? colors.accent : colors.selected,
                  };
                }}
              />
            </view>
          ))}
        </view>
      ))}
    </view>
  );
}

/** A microphone with rings that grow as it hears more. */
function Listening({ muted }: { muted: () => boolean }) {
  const level = createLevel("input", muted);
  return (
    <view class="grow items-center justify-center" style={{ minHeight: WAVE + 12 }}>
      {[1.05, 0.5].map((reach) => (
        <view
          class="absolute size-[52px] rounded-full"
          style={() => ({ background: colors.accent, opacity: 0.22, scale: 1 + level() * reach, settle: "follow" })}
        />
      ))}
      <view class="size-[52px] rounded-full items-center justify-center" style={() => ({ background: muted() ? colors.control : colors.accent })}>
        {() => <Icon name={muted() ? "mic-off" : "mic"} size={24} color={muted() ? colors.muted : colors.accentText} />}
      </view>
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
        ? [items.map(({ name, description }) => ({ label: description, checked: name === chosen, onClick: () => choose(name) }))]
        : [];
    return [
      ...pick(devices, name, (name) => audio("default", { target, name })),
      ...pick(ports, port, (name) => audio("port", { target, index, name })),
    ];
  };
  return (
    <view class="grow flex-col gap-4 px-4 pt-3.5 pb-3 rounded-group bg-raised">
      <view class="items-center gap-3">
        <view class="grow min-w-0 flex-col gap-0.5">
          <view class="font-semibold truncate" style={input ? tw("text-label") : tw("text-title")}>{() => current()?.description}</view>
          <view class="text-caption text-muted">{kind}</view>
        </view>
        {() => current() && !preview && groups().length > 0 && <MenuButton icon="chevrons-up-down" label={kind} groups={groups} />}
      </view>
      {input ? <Listening muted={muted} /> : <Waveform muted={muted} />}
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
            value={() => current()?.volume ?? 0}
            onChange={(volume) => audio("volume", { target, index: current()!.index, volume })}
            onSettle={input ? undefined : () => run("volumeChanged")}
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
      value={() => active("output")?.balance ?? 0}
      onChange={(value) => audio("balance", { index: active("output")!.index, balance: value })}
      disabled={() => computer().preview}
      format={balance}
    />
  );
}
