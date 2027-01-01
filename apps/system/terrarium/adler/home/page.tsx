import { createMemo, createSignal, textScale } from "@lantharos/adler";
import { Scroll } from "@luft/kontur";
import { machines } from "../state.ts";
import type { Machine } from "../types.ts";
import { MachineTile } from "./tile.tsx";

const GAP = 16;
const NARROWEST = 250;

/** Every machine by its screen, and then the ones each agent made. */
export function Home() {
  const [room, resize] = createSignal(0);
  const width = createMemo(() => {
    const columns = Math.max(1, Math.floor((room() + GAP) / (NARROWEST * textScale() + GAP)));
    return Math.floor((room() - GAP * (columns - 1)) / columns);
  });
  const agents = createMemo(() => [...new Set(machines().flatMap(({ agent }) => agent ?? []))]);
  const wall = (shown: Machine[]) => (
    <view class="flex-wrap" style={{ gap: GAP }}>
      {shown.map((machine) => (
        <MachineTile machine={machine} width={width()} />
      ))}
    </view>
  );
  return (
    <Scroll fill>
      <view class="flex-col grow gap-6 p-5 pb-6">
        <view class="flex-col gap-6" onLayout={resize}>
          {() => width() > 0 && wall(machines().filter(({ agent }) => !agent))}
          {() =>
            width() > 0 &&
            agents().map((name) => (
              <view class="flex-col gap-3">
                <view class="text-title font-semibold pl-1" accessibility={{ role: "heading" }}>
                  {name}
                </view>
                {wall(machines().filter(({ agent }) => agent === name))}
              </view>
            ))
          }
        </view>
      </view>
    </Scroll>
  );
}
