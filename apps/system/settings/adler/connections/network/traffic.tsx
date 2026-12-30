import { tint } from "../../shared/tints";
import { createEffect, createMemo, createSignal, displaysOn, every, onCleanup, type Child } from "@lantharos/adler";
import { colors, t, formats } from "@luft/kontur";
import { run } from "../../shared/bridge";

type Counters = { received: number; sent: number };
const COUNT = 40;
const rate = (bytes: number) => {
  const bits = bytes * 8;
  const scale = bits >= 1e9 ? 1e9 : bits >= 1e6 ? 1e6 : 1000;
  return new Intl.NumberFormat(formats, {
    style: "unit",
    unit: scale === 1e9 ? "gigabit-per-second" : scale === 1e6 ? "megabit-per-second" : "kilobit-per-second",
    maximumFractionDigits: bits >= 1e6 && bits < 1e8 ? 1 : 0,
  }).format(bits / scale);
};

export function Traffic({ device, stats, band }: { device: string; stats?: Child; band?: Child }) {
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
            set((previous) => [...previous, point].slice(-COUNT));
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
  const latest = (key: "down" | "up") => rate(history().at(-1)?.[key] ?? 0);
  const max = createMemo(() => Math.max(1, ...history().map((p) => Math.max(p.down, p.up))));
  const [width, resize] = createSignal(0);
  const [height, measure] = createSignal(0);
  const graph = (
    <view
      class="grow relative overflow-hidden"
      onLayout={(w, h) => {
        resize(w);
        measure(h);
      }}
    >
      {(["up", "down"] as const).map((key) =>
        Array.from({ length: COUNT - 1 }, (_, index) => (
          <view
            class="absolute rounded-full"
            style={() => {
              const points = history();
              const i = index + points.length - COUNT;
              if (i < 0 || !width() || !height()) return { opacity: 0 };
              const dx = width() / (COUNT - 1);
              const scale = (height() - 4) / max();
              const dy = (points[i][key] - points[i + 1][key]) * scale;
              const length = Math.hypot(dx, dy);
              return {
                x: (index + 0.5) * dx - length / 2,
                y: height() - 3 - points[i][key] * scale + dy / 2,
                width: length + 1,
                height: 2,
                rotate: (Math.atan2(dy, dx) * 180) / Math.PI,
                background: key === "down" ? tint("connections") : colors.muted,
                opacity: key === "down" ? 1 : 0.6,
              };
            }}
          />
        )),
      )}
    </view>
  );
  if (stats)
    return (
      <view class="flex-wrap gap-7 items-center">
        {stats}
        {(["down", "up"] as const).map((key) => (
          <view class="flex-col gap-0.5">
            <view class="text-label font-semibold tabular-nums">{() => latest(key)}</view>
            <view class="text-caption text-muted">{t("settings-network-" + key)}</view>
          </view>
        ))}
        {band}
        <view class="grow w-0 h-10" style={{ minWidth: 104 }}>
          {graph}
        </view>
      </view>
    );
  return (
    <view class="grow min-h-0 flex-col gap-2">
      {graph}
      <view class="text-caption text-muted tabular-nums truncate">
        {() => t("settings-home-rates", { down: latest("down"), up: latest("up") })}
      </view>
    </view>
  );
}
