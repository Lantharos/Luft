import { createSignal, textScale, type Child } from "@lantharos/adler";

const GAP = 8;
const SIDE_BY_SIDE = 560;

interface SpreadProps {
  children: Child[];
  /** Which child is the big one. */
  big?: "first" | "last";
  /** How much of the width it takes. */
  share?: number;
}

/** One big piece with smaller ones stacked beside it, as tall together as it is. */
export function Spread({ children, big = "first", share = 0.5 }: SpreadProps) {
  const [width, resize] = createSignal(0);
  const beside = () => width() >= SIDE_BY_SIDE * textScale();
  const tiles = children.filter(Boolean);
  const main = (
    <view class="flex-col shrink-0" style={() => ({ width: beside() ? Math.floor((width() - GAP) * share) : "100%" })}>
      {big === "first" ? tiles[0] : tiles.at(-1)}
    </view>
  );
  const others = (
    <view class="flex-col min-w-0" style={() => ({ gap: GAP, grow: beside() ? 1 : 0, width: beside() ? 0 : "100%" })}>
      {big === "first" ? tiles.slice(1) : tiles.slice(0, -1)}
    </view>
  );
  return (
    <view style={() => ({ gap: GAP, direction: beside() ? "row" : "column" })} onLayout={resize}>
      {big === "first" ? [main, others] : [others, main]}
    </view>
  );
}
