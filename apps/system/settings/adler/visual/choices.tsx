import { motion, createMemo, createSignal, type Child } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { currentWallpaper } from "./desktop";
import { change, read } from "../controls";

export function tileIcon(icon: string, on: () => boolean = () => false) {
  return (
    <view
      class="items-center justify-center rounded-full size-[34px] shrink-0"
      style={() => ({
        background: on() ? colors.accent : colors.hover,
        groupPressed: motion() === "full" ? { scale: 0.86 } : undefined,
      })}
    >
      {() => <Icon name={icon} size={16} color={on() ? colors.accentText : colors.text} />}
    </view>
  );
}

export function tile(key: string, id: string, icon: string, description?: string) {
  return toggleTile(
    id,
    icon,
    () => read<boolean>(key),
    (value) => change({ [key]: value }),
    description,
  );
}

export function toggleTile(id: string, icon: string, checked: () => boolean, set: (on: boolean) => void, description?: string) {
  const label = t(id);
  const on = createMemo(checked);
  return (
    <view
      class="group grow w-0 gap-3 pl-3.5 pr-4 py-2.5 items-center rounded-[18px] bg-raised hover:bg-hover"
      style={{ minHeight: 60, minWidth: 174, pressed: { background: colors.selected } }}
      accessibility={() => ({ role: "switch", label, checked: on() })}
      onClick={() => set(!on())}
    >
      {tileIcon(icon, on)}
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-sm font-medium">{label}</view>
        {description && <view class="text-[12.5px] text-muted">{t(description)}</view>}
      </view>
    </view>
  );
}

export function actionCard(id: string, icon: string, onClick: () => void, content?: Child) {
  const title = t(id);
  return (
    <view
      class="grow w-0 flex-col justify-center gap-2 p-4 bg-raised rounded-[18px] hover:bg-hover"
      style={{ minHeight: 60, minWidth: 190, pressed: { background: colors.selected } }}
      accessibility={{ role: "button", label: title }}
      onClick={onClick}
    >
      <view class="items-center gap-2">
        <Icon name={icon} size={16} color={colors.muted} />
        <view class="grow min-w-0 truncate text-[13px] text-muted">{title}</view>
        <Icon name="chevron-right" size={14} color={colors.muted} />
      </view>
      {content}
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
    <view class="gap-3" onLayout={(width) => stack(width < 480)} style={() => ({ direction: stacked() ? "column" : "row" })}>
      <view
        class="bg-raised h-[160px] rounded-[14px] overflow-hidden"
        onLayout={(w) => resize(w)}
        style={() => ({ width: stacked() ? "100%" : 0, grow: stacked() ? 0 : 1 })}
      >
        {() => wallpaper() && <image class="absolute inset-0 w-full h-full rounded-[14px]" src={wallpaper()!} fit="cover" />}
        {() => width() > 0 && preview(shown(), width())}
      </view>
      <view
        class="flex-col gap-1 justify-center bg-raised p-1 rounded-[16px]"
        style={() => ({ width: stacked() ? "100%" : "40%" })}
      >
        {items.map(({ value, label, icon }) => {
          const active = () => value === selected();
          const text = t(label);
          return (
            <view
              class="px-3 gap-3 items-center rounded-[12px]"
              style={() => ({
                minHeight: 48,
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
