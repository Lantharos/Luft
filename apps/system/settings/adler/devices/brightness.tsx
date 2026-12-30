import { after, createEffect, createMemo, createSignal, feed, onCleanup } from "@lantharos/adler";
import { colors, IconButton, t, percent, press } from "@luft/porcelain";
import type { Brightness } from "../../src/lib/bindings";
import { run } from "../connections/common";
import { Group, heading, row } from "../controls";
import { computer } from "../sections/shared";

interface Monitor {
  id: string;
  name: string;
  builtin: boolean;
}

interface SliderProps {
  label: string;
  current: () => number;
  apply: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
  disabled?: () => boolean;
}

export function Slider({
  label,
  current,
  apply,
  min = 0,
  max = 1,
  step = 0.01,
  format = percent,
  disabled = () => false,
}: SliderProps) {
  const [width, resize] = createSignal(0);
  const [draft, setDraft] = createSignal<number | null>(null);
  const value = () => draft() ?? current();
  const ratio = () => Math.min(1, Math.max(0, (value() - min) / (max - min)));
  let pointer = 0,
    start = 0;
  let stop: (() => void) | undefined;
  const clear = () => {
    stop?.();
    stop = undefined;
    setDraft(null);
  };
  onCleanup(() => stop?.());
  createEffect(() => {
    const pending = draft();
    if (pending !== null && Math.abs(current() - pending) < step / 2) clear();
  });
  const at = (x: number) => {
    if (disabled()) return;
    const position = Math.min(1, Math.max(0, (x - 7) / Math.max(1, width() - 14)));
    const amount = Number(Math.min(max, min + Math.round((position * (max - min)) / step) * step).toFixed(5));
    if (amount === value()) return;
    stop?.();
    stop = after(1500, clear);
    setDraft(amount);
    apply(amount);
  };
  return (
    <view
      class="grow min-w-0 h-8 items-center group"
      style={() => ({ opacity: disabled() ? 0.5 : 1 })}
      onLayout={resize}
      onMove={(x) => (pointer = x)}
      onClick={() => at(pointer)}
      onDrag={{
        start: (x) => {
          start = pointer = x;
          at(x);
        },
        move: (dx) => at(start + dx),
      }}
      accessibility={() => ({ role: "slider", label: label + " " + format(value()), disabled: disabled() })}
    >
      <view class="grow h-1.5 rounded-full bg-selected">
        <view class="h-full rounded-full" style={() => ({ background: colors.accent, width: `${ratio() * 100}%` })} />
      </view>
      <view
        class="absolute size-[14px] rounded-full"
        style={() => ({
          background: colors.accent,
          x: ratio() * (width() - 14),
          groupPressed: disabled() ? undefined : press(1.13),
          settle: "follow",
          boxShadow: { y: 1, blur: 3, color: "#00000044" },
        })}
      />
    </view>
  );
}

export function levelControl(label: string, current: () => number, apply: (value: number) => void, full = false) {
  const step = (amount: number) => apply(Math.min(1, Math.max(0, Math.round((current() + amount) * 100) / 100)));
  return (
    <view class="items-center gap-2" style={full ? { width: "100%" } : { width: 312, maxWidth: "63%" }}>
      <IconButton
        icon="minus"
        label={t("settings-datetime-decrease", { label })}
        disabled={() => current() <= 0}
        onClick={() => step(-0.05)}
      />
      <Slider label={label} current={current} apply={apply} />
      <IconButton
        icon="plus"
        label={t("settings-datetime-increase", { label })}
        disabled={() => current() >= 1}
        onClick={() => step(0.05)}
      />
      <view class="text-sm text-muted tabular-nums w-11 justify-end">{() => percent(current())}</view>
    </view>
  );
}

function message(name: string, key: string) {
  return (
    <view class="flex-col gap-1 py-2">
      <view class="font-medium text-[15px]">{name}</view>
      <view class="text-sm text-muted">{t("settings-display-brightness-" + key)}</view>
    </view>
  );
}

export function BrightnessControls({ monitors }: { monitors: Monitor[] }) {
  const data = feed<Brightness | null>("settings.brightness");
  const states = createMemo(() => monitors.map((head) => data()?.displays[head.id]?.state ?? "").join(","));
  const setup = createMemo(() => data()?.external);
  return () => {
    const reasons = states().split(",");
    const waiting = monitors.filter((head, i) => !head.builtin && !reasons[i]);
    const reason = setup();
    const help = reason && reason !== "ready" && waiting.length > 0;
    if (computer().preview || (!help && !reasons.some(Boolean))) return;
    return (
      <>
        {heading("settings-display-brightness")}
        <Group>
          {monitors.map(({ name, id: connector }, i) => {
            const state = reasons[i];
            if (!state) return;
            if (state !== "ready") return message(name, state);
            const current = () => {
              const reading = data()?.displays[connector];
              return reading?.state === "ready" ? reading.level : 0;
            };
            return row(
              name,
              levelControl(t("settings-display-brightness-label", { name }), current, (level) =>
                run("brightness", { connector, level }),
              ),
            );
          })}
          {help && message(waiting.length === 1 ? waiting[0].name : t("settings-display-brightness-external"), reason)}
        </Group>
      </>
    );
  };
}
