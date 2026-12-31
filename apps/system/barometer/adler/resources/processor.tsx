import { duration, FigureTile, t, Tiles } from "@luft/kontur";
import { count, decimal, frequency, memory, percent, temperature } from "../format.ts";
import { latest, ticks } from "../monitor/monitor.ts";
import type { CpuInfo, Tick } from "../monitor/types.ts";
import { Hero } from "./parts/hero.tsx";
import { History } from "./parts/history.tsx";
import { Reading } from "./parts/reading.tsx";
import type { Resource } from "./resource.ts";

const cpu = () => latest()?.cpu;
const speed = ({ cpu: { frequencies } }: Tick) =>
  frequencies?.length ? frequencies.reduce((sum, value) => sum + value, 0) / frequencies.length : null;

function Core({ index }: { index: number }) {
  return (
    <view class="grow flex-col rounded-small bg-surface overflow-hidden" style={{ height: 58 }}>
      <view class="absolute inset-0 flex-col">
        <History
          small
          label={t("barometer-cpu-core", { number: index + 1 })}
          lines={[{ value: ({ cpu }) => cpu.cores[index] }]}
          most={100}
        />
      </view>
      <view class="px-2 pt-1 text-caption text-muted tabular-nums">{() => percent(cpu()?.cores[index])}</view>
    </view>
  );
}

function Cores({ total }: { total: number }) {
  return (
    <view class="flex-col gap-2.5 rounded-group bg-raised px-1.5 pt-3 pb-1.5">
      <view class="px-2.5 text-body font-medium">{t("barometer-cpu-cores-title")}</view>
      <Tiles columns={8} narrowest={78} fill>
        {Array.from({ length: total }, (_, index) => (
          <Core index={index} />
        ))}
      </Tiles>
    </view>
  );
}

function Page({ info }: { info: CpuInfo }) {
  const heat = ticks().some(({ cpu }) => cpu.temperature !== null);
  return (
    <view class="flex-col gap-2">
      <Hero
        label={t("barometer-cpu-title")}
        name={info.name}
        figures={[{ value: () => percent(cpu()?.usage), label: t("barometer-cpu-utilization") }]}
        lines={[{ value: ({ cpu }) => cpu.usage }]}
        most={100}
      />
      <Cores total={info.logical} />
      <Tiles>
        {heat && (
          <Reading
            label={t("barometer-temperature")}
            value={() => temperature(cpu()?.temperature)}
            lines={[{ value: ({ cpu }) => cpu.temperature }]}
            floor={100}
          />
        )}
        <Reading
          label={t("barometer-cpu-speed")}
          value={() => frequency(latest() && speed(latest()!))}
          detail={info.maxFrequency && t("barometer-up-to", { value: frequency(info.maxFrequency) })}
          lines={[{ value: speed }]}
          most={info.maxFrequency ?? undefined}
        />
      </Tiles>
      <Tiles columns={4} narrowest={150}>
        <FigureTile
          icon="gauge"
          label={t("barometer-cpu-load")}
          value={() => decimal(cpu()?.load[0] ?? 0, 2)}
          detail={() =>
            t("barometer-cpu-load-before", {
              five: decimal(cpu()?.load[1] ?? 0, 2),
              fifteen: decimal(cpu()?.load[2] ?? 0, 2),
            })
          }
        />
        <FigureTile icon="layers" label={t("barometer-column-threads")} value={() => count(cpu()?.threads ?? 0)} />
        <FigureTile
          icon="shuffle"
          label={t("barometer-cpu-switches")}
          value={() => count(cpu()?.switches ?? 0)}
          detail={t("barometer-each-second")}
        />
        <FigureTile icon="clock" label={t("barometer-cpu-uptime")} value={() => duration(cpu()?.uptime ?? 0)} />
      </Tiles>
    </view>
  );
}

export const processor = (info: CpuInfo): Resource => ({
  id: "cpu",
  title: t("barometer-cpu-title"),
  icon: "cpu",
  summary: ({ cpu }) => percent(cpu.usage),
  history: { lines: [{ value: ({ cpu }) => cpu.usage }], most: 100 },
  page: () => <Page info={info} />,
  facts: () => [
    [t("barometer-model"), info.name],
    [t("barometer-cpu-cores"), t("barometer-cpu-cores-value", { cores: info.physical, threads: info.logical })],
    [t("barometer-cpu-sockets"), String(info.sockets)],
    [
      t("barometer-cpu-frequency-range"),
      info.minFrequency &&
        info.maxFrequency &&
        t("barometer-range", { from: frequency(info.minFrequency), to: frequency(info.maxFrequency) }),
    ],
    [t("barometer-cpu-scaling"), info.governor],
    [t("barometer-cpu-virtualization"), info.virtualization],
    [t("barometer-cpu-architecture"), info.architecture],
    ...info.caches.map(
      ({ level, kind, size, instances }) =>
        [
          t("barometer-cpu-cache", { level, kind }),
          instances > 1 ? `${memory(size)} × ${instances}` : memory(size),
        ] as const,
    ),
  ],
});
