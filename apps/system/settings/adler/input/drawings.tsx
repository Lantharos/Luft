import type { Child } from "@lantharos/adler";
import { colors } from "@luft/kontur";
import { read } from "../shared/controls";

const shadow = { y: 3, blur: 7, color: "#00000030" };
const shell = { background: { light: "#dedbd6", dark: "#595754" }, boxShadow: shadow };
const key = { background: { light: "#ffffff", dark: "#2b2928" }, boxShadow: { y: 1, blur: 2, color: "#00000038" } };

export function Keycaps({ size = 1 }: { size?: number }) {
  const edge = 6 * size;
  return (
    <view class="flex-col rounded-row" style={{ ...shell, width: 156 * size, gap: 3 * size, padding: [edge, edge, edge, edge] }}>
      {[10, 9, 9, 8, 5].map((count, row) => (
        <view style={{ gap: 3 * size }}>
          {Array.from({ length: count }, (_, index) => (
            <view
              class="w-0"
              style={{
                height: 10 * size,
                radius: 2 * size,
                ...key,
                grow: row === 4 && index === 2 ? 5 : index === 0 || index === count - 1 ? 1 + row / 5 : 1,
              }}
            />
          ))}
        </view>
      ))}
    </view>
  );
}

/** One key, big enough to read. */
export function Keycap({ width = 46, children }: { width?: number; children?: Child }) {
  return (
    <view class="rounded-row p-1" style={{ ...shell, width, height: 48 }}>
      <view class="grow items-center justify-center rounded-small text-caption font-semibold" style={{ ...key, margin: [0, 0, 3, 0] }}>
        {children}
      </view>
    </view>
  );
}

/** A mouse with its main button lit. Pressing a button makes it the main one, when that’s offered. */
export function MouseBody({ size = 1, choose }: { size?: number; choose?: (right: boolean) => void }) {
  return (
    <view
      class="flex-col items-center overflow-hidden"
      style={{ ...shell, width: 62 * size, height: 98 * size, radius: 29 * size, round: true }}
    >
      <view class="w-full gap-[2px]" style={{ height: 43 * size }}>
        {[false, true].map((right) => (
          <view
            class="grow"
            style={() => ({
              background: read("mouse.left-handed") === right ? { light: "#979491", dark: "#e2dfda" } : colors.hover,
              settle: "smooth",
            })}
            focusable={false}
            onClick={choose && (() => choose(right))}
          />
        ))}
      </view>
      <view class="absolute bg-recess rounded-full" style={{ round: true, y: 12 * size, width: 8 * size, height: 20 * size }} />
    </view>
  );
}

const fingers = [-0.09, 0.09];

interface PadProps {
  width: number;
  /** Where fingers rest. */
  touching?: boolean;
  /** The strip along the side that scrolls. */
  edge?: boolean;
  /** The corner that clicks like the right button. */
  corner?: boolean;
  lit?: () => boolean;
}

/** A touchpad and the part of it that does something. */
export function Pad({ width, touching, edge, corner, lit = () => true }: PadProps) {
  const height = Math.round(width * 0.64);
  const mark = () => (lit() ? colors.accent : colors.muted);
  return (
    <view class="overflow-hidden" style={{ ...shell, width, height, radius: Math.round(width * 0.075) }}>
      {edge && (
        <view
          class="absolute rounded-full"
          style={() => ({
            background: mark(),
            x: width * 0.9,
            y: height * 0.14,
            width: Math.max(3, width * 0.035),
            height: height * 0.72,
          })}
        />
      )}
      {corner && (
        <view
          class="absolute"
          style={() => ({
            background: mark(),
            x: width * 0.62,
            y: height * 0.66,
            width: width * 0.45,
            height: height * 0.45,
            radius: Math.round(width * 0.05),
          })}
        />
      )}
      {touching &&
        fingers.map((offset) => (
          <view
            class="absolute rounded-full"
            style={() => ({
              round: true,
              background: mark(),
              x: Math.round(width * (0.445 + offset)),
              y: Math.round(height * (0.42 + (offset > 0 ? -0.05 : 0.05))),
              width: Math.round(width * 0.11),
              height: Math.round(width * 0.11),
            })}
          />
        ))}
    </view>
  );
}

export function Tablet() {
  return (
    <view
      class="items-center justify-center w-[130px] h-[85px] gap-2 bg-recess rounded-small"
      style={{ boxShadow: shadow }}
    >
      <view class="gap-1 flex-col">
        {Array.from({ length: 4 }, () => (
          <view class="size-[7px] rounded-full bg-selected" />
        ))}
      </view>
      <view class="w-[98px] h-[67px] bg-selected" style={{ radius: 4 }} />
      <view
        class="absolute right-6 w-[9px] h-[91px] rounded-full items-end justify-center bg-text"
        style={{ rotate: 32, boxShadow: shadow }}
      >
        <view class="w-[3px] h-4 rounded-full bg-muted mb-5" />
      </view>
    </view>
  );
}

export function Printer() {
  return (
    <view class="items-center justify-center">
      <view class="absolute h-20 w-[82px] bg-[#faf9f5]" style={{ radius: 3, y: -12, boxShadow: shadow }} />
      <view class="w-[130px] h-[54px] rounded-row flex-col items-center justify-end pb-2" style={shell}>
        <view class="absolute right-3 top-2 size-1.5 rounded-full bg-text" />
        <view class="h-[12px] w-[100px] bg-recess" style={{ radius: 4 }} />
      </view>
      <view
        class="absolute w-20 h-9 bg-[#faf9f5] p-2 gap-1 flex-col"
        style={{ radius: 2, y: 31, boxShadow: shadow }}
      >
        {[1, 1, 0.6].map((ratio) => (
          <view class="h-[3px] rounded-full bg-[#a09d99]" style={{ width: ratio * 64 }} />
        ))}
      </view>
    </view>
  );
}
