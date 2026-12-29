import { activeTint, tint as plate, type Tint } from "./tints";
import { createSignal, textScale, type Child } from "@lantharos/adler";
import { colors, Icon, t } from "@luft/porcelain";
import { details, panels, type Destination } from "../pages";

export function NavTile({
  title,
  icon,
  onClick,
  value,
  tint,
}: {
  tint?: Tint;
  title: string;
  icon: string;
  onClick: () => void;
  value?: Child;
}) {
  return (
    <view
      class="grow w-0 items-center gap-3 px-3 rounded-[15px] bg-raised hover:bg-hover"
      style={{ height: 60, minWidth: 208, padding: [0, 14, 0, 13], pressed: { background: colors.selected }, settle: "snappy" }}
      accessibility={{ role: "button", label: title }}
      onClick={onClick}
    >
      <view
        class="size-[30px] rounded-[9px] items-center justify-center shrink-0"
        style={() => ({ background: plate(tint ?? activeTint()) })}
      >
        <Icon name={icon} size={18} color="#ffffff" />
      </view>
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-sm font-medium truncate">{title}</view>
        {() => {
          const detail = typeof value === "function" ? value() : value;
          return detail && <view class="text-[12.5px] text-muted truncate">{detail}</view>;
        }}
      </view>
      <Icon name="chevron-right" size={14} color={colors.muted} />
    </view>
  );
}

export function NavGrid({
  ids,
  open,
  values,
  tint,
}: {
  tint?: Tint;
  ids: (keyof typeof panels | keyof typeof details)[];
  open: (id: Destination) => void;
  values?: Partial<Record<Destination, () => string>>;
}) {
  const pages = { ...panels, ...details };
  return (
    <view class="flex-col gap-2">
      {Array.from({ length: Math.ceil(ids.length / 2) }, (_, i) => (
        <view class="gap-2 flex-wrap">
          {ids.slice(i * 2, i * 2 + 2).map((id) => (
            <NavTile
              tint={tint}
              title={t(pages[id].title)}
              icon={pages[id].icon}
              onClick={() => open(id)}
              value={values?.[id]}
            />
          ))}
        </view>
      ))}
    </view>
  );
}

export function optionTiles<T extends string | number>(
  items: readonly { value: T; label: string }[],
  selected: () => T,
  select: (value: T) => void,
  visual: (value: T, active: () => boolean) => Child,
  columns = items.length,
) {
  const [width, resize] = createSignal(0);
  const count = () => (width() >= 460 * textScale() ? columns : columns === 4 ? 2 : Math.min(items.length, 3));
  return (
    <view class="gap-2 flex-wrap" onLayout={(value) => resize(Math.floor(value))}>
      {items.map(({ value, label }) => {
        const active = () => selected() === value;
        const title = label.startsWith("settings-") ? t(label) : label;
        return (
          <view
            class="flex-col gap-2 items-center p-2 rounded-[15px] border-[2px]"
            style={() => ({
              width: Math.max(0, Math.floor((width() - 1 + 8) / count()) - 8),
              borderColor: active() ? colors.accent : "#00000000",
              background: active() ? colors.hover : colors.raised,
              hover: { background: colors.selected },
              pressed: { opacity: 0.78 },
              settle: "snappy",
            })}
            onClick={() => {
              if (!active()) select(value);
            }}
            accessibility={() => ({ role: "button", label: title, checked: active() })}
          >
            {visual(value, active)}
            <view
              class="text-[13px] text-center truncate w-full"
              style={() => ({ color: active() ? colors.text : colors.muted })}
            >
              {title}
            </view>
          </view>
        );
      })}
    </view>
  );
}
