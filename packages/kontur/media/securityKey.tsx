import {
  createEffect,
  createSignal,
  displaysOn,
  every,
  motion,
  onCleanup,
  type Accessor,
  type Child,
} from "@lantharos/adler";
import { Pictured } from "../layout/tile.tsx";
import { materials } from "../theme/materials.ts";

const HEIGHT = 124;
const PLUG = 24;
const OUT = 38;
const PULSE = 1400;

/** Spreads from the key’s button for as long as it wants a touch. */
function Pulse() {
  const [beat, next] = createSignal(0);
  const [visible, show] = createSignal(false);
  createEffect(() => {
    if (visible() && displaysOn() && motion() === "full") onCleanup(every(PULSE, () => next((beat) => beat + 1)));
  });
  return (
    <view class="absolute inset-0" onVisibility={show}>
      {() => {
        const still = !beat();
        return (
          <view
            class="absolute inset-0 rounded-full"
            style={{
              round: true,
              borderWidth: 2,
              borderColor: materials.paper,
              opacity: still ? 0.5 : 0,
              scale: still ? 1.4 : 2.4,
              starting: still ? undefined : { opacity: 0.8, scale: 1 },
              settle: "smooth",
              settleDuration: PULSE,
            }}
          />
        );
      }}
    </view>
  );
}

interface SecurityKeyTileProps {
  /** Beside its port, plugged in, or waiting to be touched. */
  state: Accessor<"out" | "in" | "touch">;
  /** What to do with it, or its name. */
  children: Child;
}

/** A security key beside the computer it goes in. */
export function SecurityKeyTile({ state, children }: SecurityKeyTileProps) {
  return (
    <view class="rounded-group bg-raised">
      <Pictured
        picture={
          <view class="w-full" style={{ height: HEIGHT }}>
            <view class="grow items-center justify-end">
              <view
                class="items-center shrink-0"
                style={() => ({ margin: [0, -PLUG, 0, 0], x: state() === "out" ? -OUT : 0, settle: "smooth" })}
              >
                <view
                  class="w-[92px] h-[42px] items-center gap-3 pl-3.5"
                  style={{ radius: 14, background: materials.edge, boxShadow: materials.shadow }}
                >
                  <view class="size-2 rounded-full" style={{ round: true, background: materials.dark }} />
                  <view class="size-6">
                    <view
                      class="absolute inset-0 rounded-full"
                      style={() => ({
                        round: true,
                        background: state() === "touch" ? materials.paper : materials.metal,
                        settle: "smooth",
                      })}
                    />
                    {() => state() === "touch" && <Pulse />}
                  </view>
                </view>
                <view class="h-5" style={{ width: PLUG, background: materials.metal }} />
              </view>
            </view>
            <view class="items-center" style={{ ...materials.shell, width: "36%" }}>
              <view class="w-1.5 h-[26px]" style={{ background: materials.hole, radius: 2 }} />
            </view>
          </view>
        }
      >
        <view class="text-body font-medium text-center justify-center px-4 py-3">{children}</view>
      </Pictured>
    </view>
  );
}
