import { createEffect, createMemo, createSignal, displaysOn, every, onCleanup } from "@lantharos/adler";
import { colors, language, t } from "@luft/porcelain";
import { run } from "../connections/common";

type Counters = { received: number; sent: number };
const count = 40;
const rate = (value: number) =>
  new Intl.NumberFormat(language, {
    style: "unit",
    unit: value >= 1e6 ? "megabyte-per-second" : "kilobyte-per-second",
    maximumFractionDigits: 1,
  }).format(value / (value >= 1e6 ? 1e6 : 1000));

export function Traffic({ device }: { device: string }) {
  const [history, set] = createSignal<{ down: number; up: number }[]>([]);
  createEffect(() => {
    if (!displaysOn()) return;
    let last: (Counters & { at: number }) | undefined;
    let pending = false;
    let active = true;
    const sample = () => {
      if (pending) return;
      pending = true;
      run<Counters>(
        "traffic",
        device,
        ({ received, sent }) => {
          if (!active) return;
          const at = Date.now();
          if (last && at > last.at) {
            const elapsed = (at - last.at) / 1000;
            const point = {
              down: Math.max(0, received - last.received) / elapsed,
              up: Math.max(0, sent - last.sent) / elapsed,
            };
            set((previous) => [...previous, point].slice(-count));
          }
          last = { received, sent, at };
        },
        () => (pending = false),
        () => {
          last = undefined;
        },
      );
    };
    sample();
    const cancel = every(1000, sample);
    onCleanup(() => {
      active = false;
      cancel();
    });
  });
  const max = createMemo(() => Math.max(1, ...history().map((p) => Math.max(p.down, p.up))));
  return (
    <view class="grow min-h-0 flex-col gap-2">
      <view class="grow gap-0.5 items-end">
        {Array.from({ length: count }, (_, i) => {
          const point = () => history()[history().length - count + i];
          return (
            <view class="grow w-0 flex-col justify-end h-full">
              {(["up", "down"] as const).map((key) => (
                <view
                  class="rounded-full"
                  style={() => ({
                    height: (Math.max(key === "down" ? 1 : 0, ((point()?.[key] ?? 0) / max()) * 48) + "%") as `${number}%`,
                    background: key === "up" ? colors.muted : colors.accent,
                  })}
                />
              ))}
            </view>
          );
        })}
      </view>
      <view class="text-[13px] text-muted tabular-nums truncate">
        {() => t("settings-home-rates", { down: rate(history().at(-1)?.down ?? 0), up: rate(history().at(-1)?.up ?? 0) })}
      </view>
    </view>
  );
}
