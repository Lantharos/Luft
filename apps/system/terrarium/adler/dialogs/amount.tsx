import { createSignal, type Accessor, type Child } from "@lantharos/adler";
import { colors } from "@lantharos/kontur";

const Head = ({ label, value }: { label: string; value: () => string }) => (
  <view class="items-center">
    <view class="grow text-body font-medium">{label}</view>
    <view class="text-body text-muted tabular-nums">{value}</view>
  </view>
);

/** How much of something the machine has filled, which isn’t chosen here. */
export const Filled = ({ label, value, share }: { label: string; value: () => string; share: () => number }) => (
  <view class="flex-col gap-3 rounded-group bg-raised p-4">
    <Head label={label} value={value} />
    <view class="rounded-small overflow-hidden bg-control" style={{ height: 14 }}>
      {() => <view class="h-full" style={{ width: `${share() * 100}%`, background: colors.accent }} />}
    </view>
  </view>
);

interface AmountProps {
  label: string;
  value: () => string;
  current: () => number;
  max: number;
  choose: (amount: number) => void;
  disabled?: Accessor<boolean>;
  children: Child;
}

/** An amount of something in the computer, chosen by dragging over a drawing of it. */
export function Amount({ label, value, current, max, choose, disabled = () => false, children }: AmountProps) {
  const [width, resize] = createSignal(1);
  let pointer = 0;
  let start = 0;
  const at = (x: number) => set(Math.ceil((x / width()) * max));
  const set = (amount: number) => !disabled() && choose(Math.min(max, Math.max(1, amount)));
  return (
    <view
      class="flex-col gap-3 rounded-group bg-raised p-4"
      accessibility={() => ({ role: "slider", label, value: value(), disabled: disabled() })}
      onFocusKey={(key) => {
        const step = { Left: -1, Down: -1, Right: 1, Up: 1 }[key.key];
        if (step) set(current() + step);
        return !!step;
      }}
    >
      <Head label={label} value={value} />
      <view
        onLayout={resize}
        onMove={(x) => (pointer = x)}
        onClick={() => at(pointer)}
        onDrag={{
          start: (x) => at((start = x)),
          move: (dx) => at(start + dx),
        }}
      >
        {children}
      </view>
    </view>
  );
}

const share = (amount: number, index: number, size: number) => Math.min(1, Math.max(0, amount / size - index));

interface ChipsProps {
  count: number;
  /** How much one chip holds. */
  size: number;
  height: number;
  /** How much the machine may take, and how much of it it’s using. */
  allowed: () => number;
  used: () => number | null;
}

/** The computer’s processors or memory, lit as far as the machine may go and brightest where it’s in use. */
export const Chips = ({ count, size, height, allowed, used }: ChipsProps) => (
  <view class="grow gap-1">
    {Array.from({ length: count }, (_, index) => {
      const fill = (amount: number, opacity: number) => (
        <view
          class="absolute h-full"
          style={{ width: `${share(amount, index, size) * 100}%`, background: colors.accent, opacity }}
        />
      );
      return (
        <view class="grow w-0 rounded-small overflow-hidden bg-control" style={{ height }}>
          {() => fill(allowed(), used() === null ? 1 : 0.3)}
          {() => fill(used() ?? 0, 1)}
        </view>
      );
    })}
  </view>
);
