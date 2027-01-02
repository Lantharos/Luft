import { createSignal, textScale } from "@lantharos/adler";
import type { Item } from "../catalog.ts";
import { Artwork, saying } from "../browse/tiles.tsx";
import { cover, picture } from "../store/media/pictures.ts";

const GAP = 12;
const HEIGHT = 176;
const SIDE_BY_SIDE = 640;
/** Where a screenshot starts, on its way out of the corner of a tile. */
const beside = { big: [40, 84], small: [72, 76] } as const;
/** How much of a screenshot’s width shows. */
const SHOWN = 0.97;

interface PickProps {
  item: Item;
  size: keyof typeof beside;
  show: (item: Item) => void;
}

function Pick({ item, size, show }: PickProps) {
  const [width, resize] = createSignal(0);
  const [left, top] = beside[size];
  return (
    <view
      class="grow flex-col rounded-group overflow-hidden bg-raised hover:bg-hover active:bg-selected"
      onLayout={(span) => resize(span)}
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      <view class="items-center gap-3 p-4">
        <Artwork item={item} size={44} />
        <view class="flex-col grow min-w-0 gap-0.5">
          <view class="text-label font-medium truncate">{item.name}</view>
          <view class="text-caption text-muted truncate">{saying(item)}</view>
        </view>
      </view>
      {() => {
        const shot = picture(cover(item)!)();
        const wide = (width() - left) / SHOWN;
        return (
          shot?.size &&
          wide > 0 && (
            <image
              class="absolute rounded-small"
              style={{ inset: [top, null, null, left], width: wide, height: (wide * shot.size[1]) / shot.size[0] }}
              src={shot.path}
              fit="cover"
            />
          )
        );
      }}
    </view>
  );
}

/** One app in a big tile, with two more beside it. */
export function Picks({ items: [first, ...others], show }: { items: Item[]; show: (item: Item) => void }) {
  const [width, resize] = createSignal(0);
  const wide = () => width() >= SIDE_BY_SIDE * textScale();
  return (
    <view style={() => ({ gap: GAP, direction: wide() ? "row" : "column" })} onLayout={(span) => resize(span)}>
      <view style={() => ({ width: wide() ? (width() - GAP) * 0.59 : "100%", height: 2 * HEIGHT + GAP })}>
        <Pick item={first!} size="big" show={show} />
      </view>
      <view class="flex-col" style={() => ({ gap: GAP, grow: wide() ? 1 : 0, width: wide() ? 0 : "100%" })}>
        {others.map((item) => (
          <view style={{ height: HEIGHT }}>
            <Pick item={item} size="small" show={show} />
          </view>
        ))}
      </view>
    </view>
  );
}
