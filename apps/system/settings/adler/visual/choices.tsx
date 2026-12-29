import { motion, createMemo, createSignal, type Child } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { currentWallpaper } from "./desktop";
import { change, read } from "../controls";

export function tileIcon(icon: string, on: () => boolean = () => false) {
  return (
    <view
      class="items-center justify-center rounded-full size-[34px] shrink-0"
      style={() => ({ background: on() ? colors.text : colors.hover })}
    >
      {() => <Icon name={icon} size={17} color={on() ? colors.surface : colors.text} />}
    </view>
  );
}

export function tile(key: string, id: string, icon: string) {
  return toggleTile(
    id,
    icon,
    () => read<boolean>(key),
    (value) => change({ [key]: value }),
  );
}

export function toggleTile(id: string, icon: string, checked: () => boolean, set: (on: boolean) => void) {
  const label = t(id);
  const on = createMemo(checked);
  return (
    <view
      class="grow w-0 gap-3 px-3 py-2 items-center rounded-[16px] bg-raised hover:bg-hover"
      style={{ minHeight: 58, minWidth: 204, pressed: { background: colors.selected } }}
      accessibility={() => ({ role: "switch", label, checked: on() })}
      onClick={() => set(!on())}
    >
      {tileIcon(icon, on)}
      <view class="grow min-w-0 text-[14px]">{label}</view>
      <view
        style={() => ({
          opacity: on() ? 1 : 0,
          scale: on() || motion() !== "full" ? 1 : 0.65,
          settle: "arrive",
          settleDuration: 220,
        })}
      >
        <Icon name="check" size={16} />
      </view>
    </view>
  );
}

interface Choice<T> {
  value: T;
  label: string;
  icon: string;
}

export function showcase<T extends string>(
  items: readonly Choice<T>[],
  selected: () => T,
  select: (item: T) => void,
  preview: (item: T, width: number) => Child,
) {
  const wallpaper = createMemo(currentWallpaper);
  const [width, resize] = createSignal(0);
  const [hover, highlight] = createSignal<T | null>(null);
  const shown = createMemo(() => hover() ?? selected());
  const [stacked, stack] = createSignal(false);
  return (
    <view class="gap-4" onLayout={(width) => stack(width < 480)} style={() => ({ direction: stacked() ? "column" : "row" })}>
      <view
        class="bg-raised h-[160px] rounded-[14px] overflow-hidden"
        onLayout={(w) => resize(w)}
        style={() => ({ width: stacked() ? "100%" : 0, grow: stacked() ? 0 : 1 })}
      >
        {() => wallpaper() && <image class="absolute inset-0 w-full h-full rounded-[14px]" src={wallpaper()!} fit="cover" />}
        {() => width() > 0 && preview(shown(), width())}
      </view>
      <view class="flex-col gap-1 justify-center" style={() => ({ width: stacked() ? "100%" : "40%" })}>
        {items.map(({ value, label, icon }) => {
          const active = () => value === selected();
          const text = t(label);
          return (
            <view
              class="px-4 gap-3 items-center rounded-[14px]"
              style={() => ({
                minHeight: 50,
                background: active() ? colors.selected : shown() === value ? colors.hover : undefined,
              })}
              onClick={() => select(value)}
              onHover={(inside) => highlight(inside ? value : null)}
              accessibility={() => ({ role: "button", label: text, checked: active() })}
            >
              <Icon name={icon} size={19} />
              <view class="min-w-0 grow">{text}</view>
              {() => active() && <Icon name="check" size={18} />}
            </view>
          );
        })}
      </view>
    </view>
  );
}
