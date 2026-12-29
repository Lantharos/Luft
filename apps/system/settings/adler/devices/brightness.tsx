import { after, createEffect, createMemo, createSignal, feed, onCleanup } from "@lantharos/adler";
import { IconButton, t } from "@luft/porcelain";
import type { Brightness } from "../../src/lib/bindings";
import { run } from "../connections/common";
import { heading, row } from "../controls";
import { computer } from "../sections/shared";

interface Monitor {
  id: string;
  name: string;
  builtin: boolean;
}

export function levelControl(label: string, current: () => number, apply: (value: number) => void, full = false) {
  const [width, resize] = createSignal(0),
    [draft, setDraft] = createSignal<number | null>(null);
  const value = () => draft() ?? current();
  let start = 0,
    pointer = 0;
  let stop: (() => void) | undefined;
  const clear = () => {
    stop?.();
    stop = undefined;
    setDraft(null);
  };
  onCleanup(() => stop?.());
  createEffect(() => {
    const pending = draft();
    if (pending !== null && Math.abs(current() - pending) < 0.005) clear();
  });
  const change = (next: number) => {
    const amount = Math.round(Math.max(0, Math.min(1, next)) * 100) / 100;
    if (amount === value()) return;
    stop?.();
    stop = after(1500, clear);
    setDraft(amount);
    apply(amount);
  };
  const at = (x: number) => change((x - 7) / Math.max(1, width() - 14));
  return (
    <view class="items-center gap-2" style={full ? { width: "100%" } : { width: 312, maxWidth: "63%" }}>
      <IconButton
        icon="minus"
        label={t("settings-datetime-decrease", { label })}
        disabled={() => value() <= 0}
        onClick={() => change(value() - 0.05)}
      />
      <view
        class="grow h-8 items-center group"
        onLayout={resize}
        onMove={(x) => (pointer = x)}
        onClick={() => at(pointer)}
        onDrag={{
          start: (x) => {
            start = x;
            at(x);
          },
          move: (dx) => at(start + dx),
        }}
        accessibility={() => ({ role: "slider", label: label + " " + Math.round(value() * 100) + "%" })}
      >
        <view class="grow h-1.5 rounded-full bg-selected">
          <view class="h-full bg-accent rounded-full" style={() => ({ width: `${value() * 100}%` })} />
        </view>
        <view
          class="absolute size-[14px] bg-accent rounded-full"
          style={() => ({
            x: value() * (width() - 14),
            groupPressed: { scale: 1.13 },
            settle: "follow",
            boxShadow: { y: 1, blur: 3, color: "#00000044" },
          })}
        />
      </view>
      <IconButton
        icon="plus"
        label={t("settings-datetime-increase", { label })}
        disabled={() => value() >= 1}
        onClick={() => change(value() + 0.05)}
      />
      <view class="text-sm text-muted tabular-nums w-11 justify-end">{() => Math.round(value() * 100) + "%"}</view>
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
      </>
    );
  };
}
