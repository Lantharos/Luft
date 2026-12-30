import { createEffect, createSignal, displaysOn, every, motion, onCleanup, type Color } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";

const dots = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

export function Spinner({ color = colors.text, size = 16 }: { color?: Color; size?: number }) {
  const [step, setStep] = createSignal(0);
  const [visible, show] = createSignal(false);
  createEffect(() => {
    if (visible() && displaysOn() && motion() === "full") onCleanup(every(90, () => setStep((i) => (i + 1) % 8)));
  });
  const dot = size * 0.19;
  const reach = (size - dot) / 2;
  return (
    <view class="shrink-0" style={{ width: size, height: size }} onVisibility={show}>
      {dots.map((angle, i) => (
        <view
          class="absolute rounded-full"
          style={() => ({
            width: dot,
            height: dot,
            background: color,
            x: reach + Math.cos(angle) * reach,
            y: reach + Math.sin(angle) * reach,
            opacity: 1 - ((step() - i + 8) % 8) / 9,
          })}
        />
      ))}
    </view>
  );
}
