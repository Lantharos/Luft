import { createMemo, createSignal, textScale } from "@lantharos/adler";
import { colors, Icon } from "@luft/porcelain";
import type { Item } from "../catalog.ts";
import { path } from "../store/data.ts";

export interface ListingProps {
  items: Item[];
  show: (item: Item) => void;
}

export function Artwork({ item, size }: { item: Item; size: number }) {
  const src = path(item.icon ?? "");
  return (
    <view style={{ width: size, height: size, shrink: 0 }}>
      {() =>
        src() ? (
          <image style={{ width: size, height: size, shrink: 0 }} src={src} fit="contain" />
        ) : (
          <Icon name={item.record?.startsWith("system/") ? "package" : "application-x-executable"} size={size} />
        )
      }
    </view>
  );
}

export function Products({
  items,
  show,
  compact = false,
  ranked = false,
  caption,
}: ListingProps & { compact?: boolean; ranked?: boolean; caption?: (item: Item) => string }) {
  const [width, resize] = createSignal(0);
  const tileWidth = createMemo(() => {
    const span = width() + 12;
    const target = (compact ? 213 : 296) * textScale();
    const capacity = Math.max(1, Math.floor(span / target));
    const rows = Math.max(1, Math.ceil(items.length / capacity));
    const columns = Math.max(1, Math.ceil(items.length / rows));
    return Math.max(0, Math.floor(span / columns) - 12);
  });
  return (
    <view class="flex-wrap gap-3" onLayout={(span) => resize(Math.floor(span))}>
      {items.map((item, index) => {
        const summary = !compact && (caption ? caption(item) : item.summary?.trim());
        return (
          <view
            class="items-center gap-3 py-3 px-3 rounded-[16px] bg-raised hover:bg-hover active:bg-selected"
            style={() => ({ width: tileWidth(), settle: "snappy" })}
            accessibility={{ role: "button", label: item.name }}
            onClick={() => show(item)}
          >
            {ranked && <view class="w-6 text-right text-muted text-lg tabular-nums">{index + 1}</view>}
            <Artwork size={compact ? 44 : 48} item={item} />
            <view class="flex-col w-0 grow gap-1">
              <view class="text-text text-[15px] font-medium truncate">{item.name}</view>
              {summary && summary !== item.name && <view class="text-muted text-[13px] truncate">{summary}</view>}
            </view>
          </view>
        );
      })}
    </view>
  );
}

export function Packages({ items, show }: ListingProps) {
  return (
    <view class="flex-col bg-raised rounded-[16px] p-1">
      {items.map((item) => (
        <view
          class="items-center py-3 px-2 gap-4 rounded-xl hover:bg-hover active:bg-selected"
          accessibility={{ role: "button", label: item.name }}
          onClick={() => show(item)}
        >
          <view class="flex-col w-0 grow gap-1">
            <view class="text-text font-medium text-[15px] truncate">{item.name}</view>
            {item.summary && item.summary !== item.name && (
              <view class="text-muted text-sm truncate">{item.summary}</view>
            )}
          </view>
          <Icon name="chevron-right" size={15} color={colors.muted} />
        </view>
      ))}
    </view>
  );
}
