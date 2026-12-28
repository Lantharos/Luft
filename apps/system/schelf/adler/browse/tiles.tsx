import { createSignal, textScale } from "@lantharos/adler";
import { Icon, t } from "@luft/porcelain";
import type { Item } from "../catalog.ts";
import { path } from "../store/data.ts";

export interface ListingProps {
  items: Item[];
  show: (item: Item) => void;
}

const captions = new Map(
  ["easel", "draft", "mailman", "magpie", "heft", "Strays", "Focus", "NowPlaying", "Seasons"].map((name) => [
    `com.lantharos.${name}`,
    `product-${name.toLowerCase()}`,
  ]),
);

export function Artwork({ item, size }: { item: Item; size: number }) {
  const src = path(item.icon ?? "");
  return (
    <view style={{ width: size, height: size, shrink: 0 }}>
      {() =>
        src() ? (
          <image style={{ width: size, height: size, shrink: 0 }} src={src} fit="contain" />
        ) : (
          <Icon name="application-x-executable" size={size} />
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
}: ListingProps & { compact?: boolean; ranked?: boolean }) {
  const [columns, setColumns] = createSignal(compact ? 3 : 2);
  const width = compact ? 222 : 312;
  return (
    <view
      class="flex-row flex-wrap"
      onLayout={(span) => setColumns(Math.max(1, Math.min(3, Math.floor(span / (width * textScale())))))}
    >
      {items.map((item, index) => {
        const caption = captions.get(item.id);
        const summary = caption ? t(caption) : item.summary;
        return (
          <view
            class="items-center rounded-xl gap-3 px-2 py-3 hover:bg-hover active:bg-selected"
            style={() => ({ width: `${100 / columns()}%` })}
            accessibility={{ role: "button", label: item.name }}
            onClick={() => show(item)}
          >
            {ranked && <view class="w-6 text-right text-muted text-lg tabular-nums">{index + 1}</view>}
            <Artwork size={compact ? 49 : 54} item={item} />
            <view class="flex-col w-0 grow gap-1">
              <view class="text-text text-base font-semibold">{item.name}</view>
              {summary && summary !== item.name && <view class="text-muted text-[13px]">{summary}</view>}
            </view>
          </view>
        );
      })}
    </view>
  );
}

export function AppIcons({ items, show, featured = false }: ListingProps & { featured?: boolean }) {
  const [columns, setColumns] = createSignal(featured ? 4 : 5);
  return (
    <view
      class="flex-row flex-wrap"
      onLayout={featured ? undefined : (width) => setColumns(Math.max(1, Math.floor(width / (136 * textScale()))))}
    >
      {items.map((item) => (
        <view
          class="flex-col items-center gap-3 py-4 px-2 rounded-xl hover:bg-hover active:bg-selected"
          style={() => ({ width: `${100 / columns()}%` })}
          accessibility={{ role: "button", label: item.name }}
          onClick={() => show(item)}
        >
          <Artwork item={item} size={featured ? 82 : 64} />
          <view class="text-text text-center text-[15px] font-semibold w-full">{item.name}</view>
        </view>
      ))}
    </view>
  );
}

export function Packages({ items, show }: ListingProps) {
  return (
    <view class="flex-col">
      {items.map((item) => (
        <view
          class="items-center py-3 px-2 gap-4 rounded-xl hover:bg-hover active:bg-selected"
          accessibility={{ role: "button", label: item.name }}
          onClick={() => show(item)}
        >
          <view class="flex-col w-0 grow gap-1">
            <view class="text-text font-semibold text-[15px]">{item.name}</view>
            {item.summary && item.summary !== item.name && <view class="text-muted text-sm">{item.summary}</view>}
          </view>
          <Icon name="go-next" size={15} />
        </view>
      ))}
    </view>
  );
}
