import { colors, FigureTile, t, Tiles } from "@lantharos/kontur";
import { frequency, memory, percent, temperature, watts } from "../format.ts";
import { byId, latest } from "../monitor/monitor.ts";
import type { GpuInfo, GpuSample, Tick } from "../monitor/types.ts";
import { Hero } from "./parts/hero.tsx";
import { Reading } from "./parts/reading.tsx";
import type { Resource } from "./resource.ts";

const shortName = (name: string) => name.replace(/^(NVIDIA|AMD|Intel(\(R\))?)\s+/i, "");

function Page({ info }: { info: GpuInfo }) {
  const of = (pick: (sample: GpuSample) => number | null) => (tick: Tick) => {
    const sample = byId(tick.gpus, info.id);
    return sample && pick(sample);
  };
  const now = () => byId(latest()?.gpus, info.id);
  const first = now();
  const has = (key: keyof GpuSample) => first?.[key] != null;
  const total = first?.memoryTotal ?? info.memoryTotal;
  return (
    <view class="flex-col gap-2">
      <Hero
        label={t("barometer-gpu-usage")}
        name={info.integrated ? t("barometer-gpu-integrated") : info.vendor}
        figures={[{ value: () => percent(now()?.usage), label: t("barometer-gpu-usage") }]}
        lines={[{ value: of(({ usage }) => usage) }]}
        most={100}
      />
      <Tiles>
        {has("memoryUsed") && !!total && (
          <Reading
            label={t("barometer-column-vram")}
            value={() => memory(now()?.memoryUsed ?? 0)}
            detail={t("barometer-of", { total: memory(total) })}
            lines={[{ value: of(({ memoryUsed }) => memoryUsed) }]}
            most={total}
          />
        )}
        {(has("encoder") || has("decoder")) && (
          <Reading
            label={t("barometer-gpu-engines")}
            value={() => percent(Math.max(now()?.decoder ?? 0, now()?.encoder ?? 0))}
            detail={() =>
              t("barometer-gpu-engines-detail", { decode: percent(now()?.decoder), encode: percent(now()?.encoder) })
            }
            lines={[
              { value: of(({ decoder }) => decoder) },
              { value: of(({ encoder }) => encoder), color: colors.muted },
            ]}
            most={100}
          />
        )}
        {has("temperature") && (
          <Reading
            label={t("barometer-temperature")}
            value={() => temperature(now()?.temperature)}
            lines={[{ value: of(({ temperature }) => temperature) }]}
            floor={100}
          />
        )}
        {has("power") && (
          <Reading
            label={t("barometer-gpu-power")}
            value={() => watts(now()?.power ?? 0)}
            detail={info.powerCap && t("barometer-of", { total: watts(info.powerCap) })}
            lines={[{ value: of(({ power }) => power) }]}
            most={info.powerCap ?? undefined}
            floor={10}
          />
        )}
      </Tiles>
      <Tiles columns={3} narrowest={150} fill>
        {has("clock") && (
          <FigureTile
            icon="gauge"
            label={t("barometer-gpu-clock")}
            value={() => frequency(now()?.clock)}
            detail={info.maxClock && t("barometer-up-to", { value: frequency(info.maxClock) })}
          />
        )}
        {has("memoryClock") && (
          <FigureTile
            icon="memory-stick"
            label={t("barometer-gpu-memory-clock")}
            value={() => frequency(now()?.memoryClock)}
            detail={info.maxMemoryClock && t("barometer-up-to", { value: frequency(info.maxMemoryClock) })}
          />
        )}
        {has("fan") && <FigureTile icon="fan" label={t("barometer-gpu-fan")} value={() => percent(now()?.fan)} />}
      </Tiles>
    </view>
  );
}

export const graphics = (info: GpuInfo): Resource => ({
  id: info.id,
  title: shortName(info.name),
  icon: "microchip",
  summary: ({ gpus }) => percent(byId(gpus, info.id)?.usage),
  history: { lines: [{ value: ({ gpus }) => byId(gpus, info.id)?.usage }], most: 100 },
  page: () => <Page info={info} />,
  facts: () => [
    [t("barometer-model"), info.name],
    [t("barometer-manufacturer"), info.vendor],
    [t("barometer-driver"), [info.driver, info.driverVersion].filter(Boolean).join(" ")],
    [t("barometer-gpu-slot"), info.slot],
    [t("barometer-gpu-link"), info.link],
  ],
});
