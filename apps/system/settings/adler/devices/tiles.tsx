import { optionTiles } from "../visual/navigation";
import type { Child } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/kontur";

export function choices<T extends string | number>(
  title: string,
  options: { id: T; label: string }[],
  current: () => T,
  choose: (id: T) => void,
  visual: (id: T, selected: () => boolean) => Child,
  action?: Child,
  first = false,
) {
  return (
    <>
      <view class="items-center justify-between px-2 pb-3" style={{ padding: [first ? 0 : 28, 8, 12, 8] }}>
        <view class="text-label font-semibold" accessibility={{ role: "heading" }}>
          {t(title)}
        </view>
        {action}
      </view>
      {optionTiles(
        options.map(({ id, label }) => ({ value: id, label })),
        current,
        choose,
        (id, on) => (
          <view class="h-[58px] items-center justify-center" style={() => ({ color: on() ? colors.accent : colors.muted })}>
            {visual(id, on)}
          </view>
        ),
      )}
    </>
  );
}

export function valueCard(title: string, icon: string, value: Child, onClick?: () => void, description?: Child) {
  const label = t(title);
  return (
    <view
      class="w-0 grow flex-col p-4 rounded-group gap-2 bg-raised"
      style={{ minWidth: 176, hover: onClick ? { background: colors.hover } : undefined }}
      onClick={onClick}
      accessibility={onClick ? { role: "button", label } : undefined}
    >
      <view class="gap-2 items-center">
        <Icon name={icon} size={16} color={colors.muted} />
        <view class="grow min-w-0 text-body font-medium truncate">{label}</view>
        {onClick && <Icon name="chevron-right" size={14} color={colors.muted} />}
      </view>
      <view class="text-title font-semibold truncate">{value}</view>
      {description && <view class="text-caption text-muted">{description}</view>}
    </view>
  );
}
