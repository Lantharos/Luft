import { tone, type Accessor, type Child } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import { percent } from "../theme/locale.ts";

const STROKE = 3;

function drawing(size: number, filled: number) {
  const radius = (size - STROKE) / 2;
  const around = 2 * Math.PI * radius;
  const circle = (color: string, more = "") =>
    `<circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="${color}" stroke-width="${STROKE}" ${more}/>`;
  const done = circle(
    tone(colors.accent),
    `stroke-linecap="round" stroke-dasharray="${around * filled} ${around}" transform="rotate(-90 ${size / 2} ${size / 2})"`,
  );
  const track = circle(tone(colors.text), 'stroke-opacity="0.12"');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${track}${filled > 0 ? done : ""}</svg>`;
}

interface RingProps {
  label: string;
  fraction: Accessor<number>;
  size?: number;
  children?: Child;
}

/** Goes round what it’s about as work on it moves along. */
export function Ring({ label, fraction, size = 56, children }: RingProps) {
  const filled = () => Math.round(Math.min(1, Math.max(0, fraction())) * 100) / 100;
  return (
    <view
      class="shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      accessibility={() => ({ role: "progress", label, value: percent(filled()) })}
    >
      <image class="absolute inset-0 size-full" src={() => drawing(size, filled())} />
      {children}
    </view>
  );
}
