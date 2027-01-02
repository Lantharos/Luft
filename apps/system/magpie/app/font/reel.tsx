import { createEffect, createMemo, createSignal, For, type Accessor, type Child } from "@lantharos/adler";
import { STRIP } from "../shell/dock.tsx";

/** How far before an edge things start to fade. */
const EDGE = 60;
const GAP = 4;

interface ReelProps {
  count: number;
  /** How wide each of them is. */
  wide: number;
  /** The one that stays in sight. */
  open: Accessor<number>;
  /** One of them, in a place as wide as it is. */
  children: (index: number) => Child;
}

/** Things side by side in the middle of a dock, which scroll when there are too many. */
export function Reel({ count, wide, open, children }: ReelProps) {
  const [width, resize] = createSignal(0);
  const [moved, move] = createSignal(0);
  const pitch = wide + GAP;
  const length = count * pitch - GAP;
  const resting = createMemo(() => {
    if (length <= width()) return (length - width()) / 2;
    return Math.min(length - width(), Math.max(0, open() * pitch + wide / 2 - width() / 2));
  });
  const offset = () => resting() + moved();
  createEffect(() => {
    resting();
    move(0);
  });
  const left = (index: number) => index * pitch - offset();
  const shown = createMemo(() => {
    const first = Math.max(0, Math.floor(offset() / pitch));
    const last = Math.min(count, Math.ceil((offset() + width()) / pitch));
    return Array.from({ length: width() ? last - first : 0 }, (_, index) => first + index);
  });
  /** Things fade towards an edge with more behind it. */
  const clear = (index: number) => {
    const middle = left(index) + wide / 2;
    const before = offset() > 1 ? middle / EDGE : 1;
    const after = offset() < length - width() - 1 ? (width() - middle) / EDGE : 1;
    return Math.max(0, Math.min(1, before, after));
  };
  return (
    <view
      class="grow overflow-hidden"
      style={{ height: STRIP }}
      focusGroup
      onLayout={(width) => resize(width)}
      onScroll={(delta, sideways) => {
        if (length <= width()) return;
        const by = Math.abs(sideways) > Math.abs(delta) ? sideways : delta;
        move(Math.min(length - width(), Math.max(0, offset() + by)) - resting());
      }}
    >
      <For each={shown} by={(index) => index}>
        {(each) => {
          const index = each();
          return (
            <view
              class="absolute"
              style={() => ({
                inset: [0, null, null, 0],
                width: wide,
                height: STRIP,
                x: left(index),
                opacity: clear(index),
                settle: "smooth",
              })}
            >
              {children(index)}
            </view>
          );
        }}
      </For>
    </view>
  );
}
