import { after, createEffect, createSignal, onCleanup } from "@lantharos/adler";
import { colors } from "../colors.ts";
import { percent } from "../locale.ts";
import { press } from "../motion.ts";

interface SliderProps {
  label: string;
  current: () => number;
  apply: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
  disabled?: () => boolean;
}

export function Slider({
  label,
  current,
  apply,
  min = 0,
  max = 1,
  step = 0.01,
  format = percent,
  disabled = () => false,
}: SliderProps) {
  const [width, resize] = createSignal(0);
  const [draft, setDraft] = createSignal<number | null>(null);
  const value = () => draft() ?? current();
  const ratio = () => Math.min(1, Math.max(0, (value() - min) / (max - min)));
  let pointer = 0,
    start = 0;
  let stop: (() => void) | undefined;
  const clear = () => {
    stop?.();
    stop = undefined;
    setDraft(null);
  };
  onCleanup(() => stop?.());
  createEffect(() => {
    const pending = draft();
    if (pending !== null && Math.abs(current() - pending) < step / 2) clear();
  });
  const at = (x: number) => {
    if (disabled()) return;
    const position = Math.min(1, Math.max(0, (x - 7) / Math.max(1, width() - 14)));
    const amount = Number(Math.min(max, min + Math.round((position * (max - min)) / step) * step).toFixed(5));
    if (amount === value()) return;
    stop?.();
    stop = after(1500, clear);
    setDraft(amount);
    apply(amount);
  };
  return (
    <view
      class="grow min-w-0 h-8 items-center group"
      style={() => ({ opacity: disabled() ? 0.5 : 1 })}
      onLayout={resize}
      onMove={(x) => (pointer = x)}
      onClick={() => at(pointer)}
      onDrag={{
        start: (x) => {
          start = pointer = x;
          at(x);
        },
        move: (dx) => at(start + dx),
      }}
      accessibility={() => ({ role: "slider", label: label + " " + format(value()), disabled: disabled() })}
    >
      <view class="grow h-1.5 rounded-full bg-selected">
        <view class="h-full rounded-full" style={() => ({ background: colors.accent, width: `${ratio() * 100}%` })} />
      </view>
      <view
        class="absolute size-[14px] rounded-full"
        style={() => ({
          background: colors.accent,
          x: ratio() * (width() - 14),
          groupPressed: disabled() ? undefined : press(1.13),
          settle: "follow",
          boxShadow: { y: 1, blur: 3, color: "#00000044" },
        })}
      />
    </view>
  );
}
