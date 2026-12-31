import { after, createEffect, createSignal, onCleanup } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import { percent } from "../theme/locale.ts";
import { press } from "../theme/motion.ts";

export interface SliderProps {
  label: string;
  current: () => number;
  apply: (value: number) => void;
  /** Runs once someone has settled on an amount, after letting go or pressing a key. */
  settled?: () => void;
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
  settled,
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
  const at = (x: number) => set(min + Math.min(1, Math.max(0, (x - 9) / Math.max(1, width() - 18))) * (max - min));
  const set = (wanted: number) => {
    if (disabled()) return;
    const nearest = min + Math.round((wanted - min) / step) * step;
    const amount = Number(Math.min(max, Math.max(min, nearest)).toFixed(5));
    if (amount === value()) return;
    stop?.();
    stop = after(1500, clear);
    setDraft(amount);
    apply(amount);
  };
  return (
    <view
      class="grow min-w-0 h-8 items-center rounded-full group"
      onFocusKey={(key) => {
        const direction = { Left: -1, Down: -1, Right: 1, Up: 1 }[key.key];
        if (direction) set(value() + direction * Math.max(step, (max - min) / 20));
        else if (key.key === "Home" || key.key === "End") set(key.key === "Home" ? min : max);
        else return false;
        settled?.();
        return true;
      }}
      style={() => ({ opacity: disabled() ? 0.5 : 1 })}
      onLayout={resize}
      onMove={(x) => (pointer = x)}
      onClick={() => {
        at(pointer);
        settled?.();
      }}
      onDrag={{
        start: (x) => {
          start = pointer = x;
          at(x);
        },
        move: (dx) => at(start + dx),
        end: () => settled?.(),
      }}
      accessibility={() => ({ role: "slider", label, value: format(value()), disabled: disabled() })}
    >
      <view class="grow h-1.5 rounded-full bg-selected">
        <view
          class="h-full rounded-full"
          style={() => ({ background: colors.accent, width: 9 + ratio() * Math.max(0, width() - 18) })}
        />
      </view>
      <view
        focusRing
        class="absolute size-[18px] rounded-full"
        style={() => ({
          background: "#ffffff",
          x: ratio() * (width() - 18),
          groupPressed: disabled() ? undefined : press(1.13),
          settle: "follow",
          boxShadow: { y: 1, blur: 3, color: "#00000050" },
        })}
      />
    </view>
  );
}
