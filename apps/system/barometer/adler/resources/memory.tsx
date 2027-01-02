import { FigureTile, Spread, type PlainMessageId, t, Tiles } from "@lantharos/kontur";
import type { MemorySample, Tick } from "../commands.ts";
import { decimal, memory as text, percent, share } from "../format.ts";
import { latest } from "../monitor/monitor.ts";
import { Hero } from "./parts/hero.tsx";
import { Reading } from "./parts/reading.tsx";
import { Shares } from "./parts/shares.tsx";
import type { Resource } from "./resource.ts";

const used = ({ total, available }: MemorySample) => total - available;
const swapped = ({ swapTotal, swapFree }: MemorySample) => swapTotal - swapFree;
const kinds: Partial<Record<string, PlainMessageId>> = {
  compressed: "barometer-swap-kind-compressed",
  partition: "barometer-swap-kind-partition",
  file: "barometer-swap-kind-file",
};

function Page() {
  const now = () => latest()!.memory;
  const { total, swapTotal } = now();
  const shares = [
    ["barometer-memory-apps", (now: MemorySample) => Math.min(now.anon, used(now)), 1],
    ["barometer-memory-system", (now: MemorySample) => Math.max(0, used(now) - now.anon), 0.55],
    ["barometer-memory-cache", ({ available, free }: MemorySample) => Math.max(0, available - free), 0.28],
    ["barometer-free", ({ free }: MemorySample) => free, undefined],
  ] as const;
  return (
    <view class="flex-col gap-2">
      <Hero
        label={t("barometer-memory-title")}
        name={t("barometer-memory-installed", { size: text(total) })}
        figures={[
          { value: () => text(used(now())), label: t("barometer-memory-in-use") },
          { value: () => text(now().available), label: t("barometer-memory-available") },
        ]}
        lines={[{ value: ({ memory }) => used(memory) }]}
        most={total}
      />
      <Shares
        label={t("barometer-memory-composition")}
        shares={shares.map(([label, amount, strength]) => ({
          label: t(label),
          amount: () => amount(now()),
          text: () => text(amount(now())),
          strength,
        }))}
      />
      <Spread share={0.62}>
        {swapTotal ? (
          <Reading
            label={t("barometer-swap")}
            value={() => text(swapped(now()))}
            detail={t("barometer-of", { total: text(swapTotal) })}
            lines={[{ value: ({ memory }) => swapped(memory) }]}
            most={swapTotal}
          />
        ) : null}
        <FigureTile
          icon="shrink"
          label={t("barometer-swap-compressed")}
          value={() => {
            const { compressed } = now();
            return compressed?.size ? `${decimal(compressed.stored / compressed.size, 1)}×` : "–";
          }}
          detail={() => {
            const { compressed } = now();
            return (
              compressed &&
              t("barometer-swap-compressed-value", { stored: text(compressed.stored), size: text(compressed.size) })
            );
          }}
        />
      </Spread>
      <Tiles>
        <FigureTile icon="save" label={t("barometer-memory-dirty")} value={() => text(now().dirty)} />
        <FigureTile
          icon="hand"
          label={t("barometer-memory-committed")}
          value={() => text(now().committed)}
          detail={t("barometer-memory-committed-detail")}
        />
      </Tiles>
    </view>
  );
}

const fraction = ({ memory }: Tick) => share(used(memory), memory.total);

export const memory = (): Resource => ({
  id: "memory",
  title: t("barometer-memory-title"),
  icon: "memory-stick",
  summary: (tick) => percent(fraction(tick)),
  history: { lines: [{ value: fraction }], most: 100 },
  page: () => <Page />,
  facts: () => {
    const now = latest()!.memory;
    return [
      [t("barometer-memory-apps-detail"), text(now.anon)],
      [t("barometer-memory-cached"), text(now.cached + now.buffers)],
      [t("barometer-memory-shared"), text(now.shared)],
      [t("barometer-memory-kernel"), text(now.kernel)],
      [t("barometer-swap-cached"), now.swapCached > 0 && text(now.swapCached)],
      ...(now.swaps ?? []).map(
        ({ name, kind, size, used }) =>
          [
            `${name} · ${kinds[kind] ? t(kinds[kind]) : kind}`,
            t("barometer-used-of", { used: text(used), total: text(size) }),
          ] as const,
      ),
    ];
  },
});
