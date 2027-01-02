import { type Accessor, createSignal } from "@lantharos/adler";
import { Segmented, percent, t } from "@lantharos/kontur";
import { stats as readStats, type Platform, type Stats } from "../../commands.ts";
import { everyDay } from "../scale.ts";
import { DailyChart, count } from "./chart.tsx";
import { Loaded } from "../dashboard.tsx";

const platforms = {
  "linux-x86_64": "linux",
  "linux-aarch64": "linux-arm",
  "windows-x86_64": "windows",
  "windows-aarch64": "windows-arm",
  "macos-aarch64": "macos-apple",
  "macos-x86_64": "macos-intel",
  "macos-universal": "macos",
  android: "android",
  any: "any",
  luft: "luft",
  "luft-x86_64": "luft",
  "luft-aarch64": "luft-arm",
} as const satisfies Record<Platform, string>;

export function platformName(platform: Platform) {
  return t(`developer-platform-${platforms[platform]}`);
}

type Measure = keyof Stats["total"];

function Breakdown({ title, rows }: { title: string; rows: [string, number][] }) {
  const merged = new Map<string, number>();
  let total = 0;
  for (const [name, value] of rows) {
    merged.set(name, (merged.get(name) ?? 0) + value);
    total += value;
  }
  const sorted = [...merged].sort((a, b) => b[1] - a[1]);
  const maximum = sorted[0]?.[1] || 1;
  return (
    <view class="flex-col grow min-w-[198px] w-0 gap-3">
      <view class="font-semibold px-1">{title}</view>
      <view class="flex-col gap-3.5 bg-raised rounded-group p-4">
        {sorted.length ? (
          sorted.map(([name, value]) => (
            <view class="flex-col gap-1.5">
              <view class="items-center gap-2 tabular-nums">
                <view class="grow min-w-0 truncate text-body" accessibility={{ label: name }}>
                  {name}
                </view>
                <view class="text-body">{count(value)}</view>
                <view class="text-caption text-muted text-right min-w-8">{percent(total ? value / total : 0)}</view>
              </view>
              <view class="h-1.5 rounded-full bg-line">
                <view class="h-full rounded-full bg-accent" style={{ width: `${(value / maximum) * 100}%` }} />
              </view>
            </view>
          ))
        ) : (
          <view class="text-body text-muted">{t("developer-nothing-yet")}</view>
        )}
      </view>
    </view>
  );
}

function Results({
  stats,
  period,
  downloads,
  measure,
  choose,
}: {
  stats: Stats;
  period: number;
  downloads: boolean;
  measure: Accessor<Measure>;
  choose: (value: Measure) => void;
}) {
  const days = everyDay(stats.days, period);
  const installs = t(downloads ? "developer-stats-downloads" : "developer-stats-installs");
  const updates = t("developer-stats-updates");
  const total = (name: string, value: number) => (
    <view class="w-0 grow flex-col gap-0.5">
      <view class="text-page font-semibold tabular-nums">{count(value)}</view>
      <view class="text-body text-muted">{name}</view>
    </view>
  );
  return (
    <view class="flex-col gap-5 pt-1">
      <view class="gap-4 px-1">
        {total(installs, stats.total.installs)}
        {total(updates, stats.total.updates)}
        {total(t("developer-stats-busiest"), Math.max(...days.map((day) => day.installs)))}
      </view>
      <DailyChart days={days} downloads={downloads} names={{ installs, updates }} />
      <view class="justify-end">
        <Segmented
          label={t("developer-stats-measure")}
          value={measure}
          options={[
            ["installs", installs],
            ["updates", updates],
          ]}
          onChange={choose}
        />
      </view>
      {() => {
        const key = measure();
        return (
          <view class="flex-wrap gap-4 items-start">
            <Breakdown
              title={t("developer-stats-by-version")}
              rows={stats.versions.map((row) => [row.version, row[key]])}
            />
            <Breakdown
              title={t("developer-stats-by-system")}
              rows={stats.platforms.map((row) => [platformName(row.platform), row[key]])}
            />
            <Breakdown
              title={t("developer-stats-by-source")}
              rows={stats.sources.map((row) => [t(`developer-source-${row.source}`), row[key]])}
            />
          </view>
        );
      }}
    </view>
  );
}

export function StatsPage({ id, downloads }: { id: string; downloads: boolean }) {
  const [period, setPeriod] = createSignal(30);
  const [measure, choose] = createSignal<Measure>("installs");
  return (
    <>
      <view class="justify-end">
        <Segmented
          label={t("developer-stats-period")}
          value={period}
          options={[7, 30, 90].map((days) => [days, t("developer-stats-days", { count: days })] as const)}
          onChange={setPeriod}
        />
      </view>
      {() => {
        const days = period();
        return (
          <Loaded name={["stats", id, String(days)]} ask={() => readStats(id, days)}>
            {(stats) => (
              <Results stats={stats} period={days} downloads={downloads} measure={measure} choose={choose} />
            )}
          </Loaded>
        );
      }}
    </>
  );
}
