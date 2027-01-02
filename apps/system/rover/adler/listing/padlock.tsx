import type { Accessor } from "@lantharos/adler";
import { colors, materials } from "@lantharos/kontur";

const WIDTH = 46;
const LIFT = 10;

/** A padlock that shuts or springs open. */
export function Padlock({ locked = () => true, width = WIDTH }: { locked?: Accessor<boolean>; width?: number }) {
  const scale = width / WIDTH;
  const of = (size: number) => size * scale;
  return (
    <view class="relative shrink-0" style={{ width, height: of(56) }}>
      <view
        class="absolute"
        style={() => ({
          inset: [of(6), null, null, of(9)],
          width: of(28),
          height: of(36),
          y: locked() ? 0 : -of(LIFT),
          borderWidth: of(5),
          borderColor: materials.metal,
          radius: of(14),
          round: true,
          settle: "snappy",
        })}
      />
      <view
        class="absolute flex-col items-center justify-center"
        style={{
          inset: [of(23), 0, 0, 0],
          radius: of(10),
          background: colors.accent,
          boxShadow: { y: of(2), blur: of(6), color: "#00000040" },
        }}
      >
        <view
          class="rounded-full"
          style={{ round: true, width: of(7), height: of(7), background: colors.accentText }}
        />
        <view style={{ width: of(3), height: of(7), margin: [-of(1), 0, 0, 0], background: colors.accentText }} />
      </view>
    </view>
  );
}
