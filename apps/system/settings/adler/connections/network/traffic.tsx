import { batch, createEffect, createSignal, every, onCleanup, type Child } from "@lantharos/adler";
import { displaysOn } from "@lantharos/adler/shell";
import { colors, formats, Graph, peakOf, t } from "@lantharos/kontur";
import { run } from "../../shared/bridge";

type Counters = { received: number; sent: number };
const COUNT = 40;
/** Values kept past the edge while the lines slide. */
const SLIDING = 4;
const rate = (bytes: number) => {
  const bits = bytes * 8;
  const scale = bits >= 1e9 ? 1e9 : bits >= 1e6 ? 1e6 : 1000;
  return new Intl.NumberFormat(formats(), {
    style: "unit",
    unit: scale === 1e9 ? "gigabit-per-second" : scale === 1e6 ? "megabit-per-second" : "kilobit-per-second",
    maximumFractionDigits: bits >= 1e6 && bits < 1e8 ? 1 : 0,
  }).format(bits / scale);
};

export function Traffic({ device, stats, band }: { device: string; stats?: Child; band?: Child }) {
  const [history, set] = createSignal<{ down: number; up: number }[]>([]);
  const [count, setCount] = createSignal(0);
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
            batch(() => {
              set((previous) => [...previous, point].slice(-COUNT - SLIDING));
              setCount((count) => count + 1);
            });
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
  const lines = () => [
    { values: history().map(({ down }) => down), color: colors.accent, fill: 0.14 },
    { values: history().map(({ up }) => up), color: colors.muted },
  ];
  const graph = (
    <Graph
      label={t("settings-network-traffic")}
      lines={lines}
      count={count}
      points={() => COUNT}
      most={() => Math.max(1, peakOf(lines(), COUNT))}
    />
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
