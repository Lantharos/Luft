import { colors, Icon } from "@luft/kontur";
import { dark, edge, metal, shell } from "../shared/materials";
import { Backdrop } from "../wallpaper/current";

const lit = (on: boolean) => ({ background: on ? colors.accent : colors.control, settle: "smooth" as const });

const WAVES = [10, 36, 62];

function Waves({ strength }: { strength: () => number }) {
  return (
    <view class="absolute overflow-hidden" style={{ width: 62, height: 44, inset: [2, null, null, 47] }}>
      {WAVES.map((size, i) => (
        <view
          class="absolute"
          style={() => ({
            width: size,
            height: size,
            inset: [44 - size / 2 - 5, null, null, 31 - size / 2],
            radius: size / 2,
            round: true,
            borderWidth: 5,
            borderColor: strength() > i ? colors.accent : colors.control,
            settle: "smooth",
          })}
        />
      ))}
    </view>
  );
}

interface RouterProps {
  /** How many of its three waves reach here. */
  strength: () => number;
  wired: () => boolean;
}

/** The router this computer is on, by air or by cable. */
export function RouterPicture({ strength, wired }: RouterProps) {
  return (
    <view class="w-[156px] h-[112px] shrink-0">
      {() => !wired() && <Waves strength={strength} />}
      {[20, 131].map((x, i) => (
        <view
          class="absolute w-[5px] rounded-full"
          style={{ height: 52, inset: [22, null, null, x], rotate: i ? 9 : -9, background: metal }}
        />
      ))}
      <view class="absolute rounded-row items-center justify-between px-3" style={{ ...shell, inset: [62, 8, 14, 8] }}>
        <view class="gap-1.5">
          {[0, 1, 2].map((i) => (
            <view class="size-1.5 rounded-full" style={() => ({ round: true, ...lit(wired() || strength() > i) })} />
          ))}
        </view>
        <view class="gap-1">
          {[0, 1, 2].map((i) => (
            <view
              class="w-3.5 h-3"
              style={() => ({ radius: 2, ...(i === 2 && wired() ? lit(true) : { background: dark }) })}
            />
          ))}
        </view>
      </view>
      {() =>
        wired() && <view class="absolute w-[5px] h-7 rounded-full bg-accent" style={{ inset: [84, null, null, 125] }} />
      }
    </view>
  );
}

function Headphones() {
  return (
    <view class="w-14 h-14">
      <view class="absolute overflow-hidden" style={{ width: 46, height: 26, inset: [2, null, null, 5] }}>
        <view style={{ width: 46, height: 60, radius: 23, round: true, borderWidth: 5, borderColor: metal }} />
      </view>
      {[1, 39].map((x) => (
        <view class="absolute w-4 rounded-small" style={{ background: dark, height: 28, inset: [24, null, null, x] }} />
      ))}
    </view>
  );
}

/** A phone and headphones, joined while Bluetooth is on. */
export function BluetoothPicture({ on }: { on: () => boolean }) {
  return (
    <view class="w-[156px] h-[112px] shrink-0 items-center justify-center gap-2.5">
      <view
        class="overflow-hidden items-center justify-center bg-recess"
        style={{ width: 52, height: 98, radius: 11, borderWidth: 3, borderColor: edge, boxShadow: shell.boxShadow }}
      >
        <view class="absolute inset-0" style={() => ({ opacity: on() ? 1 : 0.25, settle: "smooth" })}>
          <Backdrop />
        </view>
        <Icon name="bluetooth" size={24} color="#ffffff" />
      </view>
      <view class="gap-1">
        {[0, 1, 2].map(() => (
          <view class="size-1.5 rounded-full" style={() => ({ round: true, ...lit(on()) })} />
        ))}
      </view>
      <Headphones />
    </view>
  );
}
