import { createSignal, every, type Color, type DrawnLine } from "@lantharos/adler";
import { ceilingOf, colors, Graph, peakOf, percentPoints, Section, Sections, Tiles } from "../index.ts";

const POINTS = 60;

type Samples = { values: (number | null)[]; count: number };

function walk(start: number, step: number) {
  let value = start;
  return () => (value = Math.min(100, Math.max(1, value + (start - value) * 0.08 + (Math.random() - 0.5) * step)));
}

const burst = (size: number) => () => (Math.random() < 0.16 ? size * (0.4 + Math.random() * 0.6) : Math.random() * 3);

const missing = (next: () => number) => {
  let left = 14;
  return () => (left-- > 6 || left < 0 ? next() : null);
};

function follow(next: () => number | null, filled = POINTS): () => Samples {
  const [samples, set] = createSignal<Samples>({ values: Array.from({ length: filled }, next), count: filled });
  every(1000, () => set(({ values, count }) => ({ values: [...values, next()].slice(-POINTS - 4), count: count + 1 })));
  return samples;
}

function Plot({
  label,
  sources,
  height,
}: {
  label: string;
  sources: [() => Samples, Color, number][];
  height: number;
}) {
  const lines = (): DrawnLine[] => sources.map(([samples, color, fill]) => ({ values: samples().values, color, fill }));
  return (
    <view class="flex-col rounded-group bg-raised overflow-hidden" style={{ height }}>
      <view class="items-center justify-between px-4 pt-3 pb-1">
        <view class="text-body font-medium">{label}</view>
        <view class="text-body text-muted tabular-nums">
          {() => percentPoints(sources[0]![0]().values.at(-1) ?? 0)}
        </view>
      </view>
      <Graph
        label={label}
        lines={lines}
        count={() => sources[0]![0]().count}
        points={() => POINTS}
        most={() => ceilingOf(peakOf(lines(), POINTS), 10)}
        guides={height > 150 ? 4 : 0}
      />
    </view>
  );
}

export function Graphs() {
  const busy = follow(walk(34, 22));
  const read = follow(burst(80));
  const write = follow(burst(45));
  const gap = follow(missing(walk(50, 16)));
  const fresh = follow(walk(40, 30), 6);
  const calm = follow(walk(20, 3));
  return (
    <Sections>
      <Section title="One line">
        <Plot label="Processor" sources={[[busy, colors.accent, 0.12]]} height={230} />
      </Section>
      <Section title="Two lines">
        <Plot
          label="Drive"
          sources={[
            [read, colors.secondary, 0.16],
            [write, colors.muted, 0],
          ]}
          height={200}
        />
      </Section>
      <Section title="Small ones">
        <Tiles columns={3} narrowest={160}>
          <Plot label="With a gap" sources={[[gap, colors.secondary, 0.16]]} height={110} />
          <Plot label="Just started" sources={[[fresh, colors.accent, 0.12]]} height={110} />
          <Plot label="Calm" sources={[[calm, colors.accent, 0.12]]} height={110} />
        </Tiles>
      </Section>
    </Sections>
  );
}
