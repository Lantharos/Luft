import { createMemo, createSignal, onKey, tone } from "@lantharos/adler";
import { colors, dialogOpen, localized, t, textFocused } from "@lantharos/kontur";
import type { DayCounts } from "../../commands.ts";
import { path } from "../scale.ts";

const counts = localized((formats) => new Intl.NumberFormat(formats));
export const count = (value: number) => counts().format(value);
const shortCount = localized(
  (formats) => new Intl.NumberFormat(formats, { notation: "compact", maximumFractionDigits: 1 }),
);
const date = localized(
  (formats) => new Intl.DateTimeFormat(formats, { month: "short", day: "numeric", timeZone: "UTC" }),
);
const series = [
  { key: "installs", color: colors.text },
  { key: "updates", color: colors.tertiary },
] as const;

const height = 164;
const pad = 8;
const gutter = 44;

function scale(peak: number) {
  const rough = Math.max(1, peak / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough && Number.isInteger(n))!;
  return Array.from({ length: Math.max(1, Math.ceil(peak / step)) + 1 }, (_, i) => i * step);
}

export function DailyChart({
  days,
  downloads,
  names,
}: {
  days: DayCounts[];
  downloads: boolean;
  names: Record<"installs" | "updates", string>;
}) {
  const [width, resize] = createSignal(0);
  const [active, select] = createSignal<number | null>(null);
  const inspecting = createMemo(() => active() !== null);
  const ready = createMemo(() => width() > gutter + pad);
  const ticks = scale(Math.max(...days.map((day) => Math.max(day.installs, day.updates))));
  const maximum = ticks.at(-1)!;
  const last = days.length - 1;
  const x = (index: number) => gutter + (index / last) * (width() - gutter - pad);
  const y = (value: number) => pad + height * (1 - value / maximum);
  const dayLabel = (index: number) => date().format(Date.parse(days[index]!.day));
  const currentDate = createMemo(() => dayLabel(active() ?? last));
  const selected = () => days[active() ?? last]!;
  const at = (index: number) => select(Math.max(0, Math.min(last, index)));
  const pointer = (px: number) => at(Math.round(((px - gutter) / (width() - gutter - pad)) * last));
  const label = () => {
    const flag = downloads ? "yes" : "no";
    const index = active();
    if (index === null) return t("developer-stats-chart", { downloads: flag });
    const { installs, updates } = selected();
    return t("developer-stats-chart-day", { downloads: flag, date: currentDate(), installs, updates });
  };
  onKey(({ key, ctrl, alt, logo }) => {
    if (textFocused() || dialogOpen() || ctrl || alt || logo) return;
    if (key === "Left" || key === "Right") at((active() ?? last) + (key === "Left" ? -1 : 1));
  });
  function lines() {
    const strokes = series.map(({ key, color }) => {
      const points = path(days.map((day, i) => [x(i), y(day[key])]));
      return `<path d="${points}" stroke="${tone(color)}"/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width()}" height="${height + pad * 2}" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${strokes.join("")}</svg>`;
  }
  return (
    <view class="flex-col gap-2 rounded-group bg-raised px-4 py-3">
      <view class="items-center gap-5 h-6">
        {series.map(({ key, color }) => (
          <view class="items-center gap-2">
            <view class="size-2 rounded-full" style={{ background: color }} />
            <view class="text-body text-muted">{names[key]}</view>
            <view class="text-body font-medium tabular-nums" style={{ minWidth: 9 * count(maximum).length }}>
              {() => count(selected()[key])}
            </view>
          </view>
        ))}
        <view class="grow" />
        <view class="text-body text-muted tabular-nums">{currentDate}</view>
      </view>
      <view
        style={{ height: height + pad * 2 }}
        accessibility={() => ({ role: "slider", label: label() })}
        onLayout={resize}
        onMove={pointer}
        onHover={(over) => {
          if (!over) select(null);
        }}
      >
        {ticks.map((tick) => (
          <view class="absolute w-full h-4 items-center" style={{ y: y(tick) - pad }}>
            <view class="text-right text-caption text-muted tabular-nums pr-2" style={{ width: gutter }}>
              {shortCount().format(tick)}
            </view>
            <view class="h-px bg-line grow mr-2" />
          </view>
        ))}
        {() => ready() && <image class="absolute inset-0" src={lines} />}
        {() =>
          inspecting() && (
            <view class="absolute" style={() => ({ x: x(active() ?? last) })}>
              <view class="absolute w-px bg-selected" style={{ y: pad, height }} />
              {series.map(({ color, key }) => (
                <view
                  class="absolute size-2.5 rounded-full"
                  style={() => ({
                    x: -5,
                    y: y(selected()[key]) - 5,
                    background: color,
                    borderColor: colors.surface,
                    borderWidth: 2,
                  })}
                />
              ))}
            </view>
          )
        }
      </view>
      <view class="justify-between pr-2" style={{ margin: [0, 0, 0, gutter] }}>
        {[0, Math.floor(last / 2), last].map((index) => (
          <view class="text-caption text-muted">{dayLabel(index)}</view>
        ))}
      </view>
    </view>
  );
}
