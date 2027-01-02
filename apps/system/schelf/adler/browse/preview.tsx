import { createSignal, textScale } from "@lantharos/adler";
import { colors, enter } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import { Actions } from "../product/header.tsx";
import { createProduct } from "../product/model.ts";
import { picture } from "../store/media/pictures.ts";
import { Artwork, washed } from "./tiles.tsx";

const SHORTEST = 430;
/** How wide the screenshot in the middle gets, and how much of the room it takes. */
const WIDEST = 620;
const SHARE = 0.66;
/** How the ones at its sides compare, and how far down they start. */
const SMALLER = 0.8;
const LOWER = 44;
/** The least room that shows enough of those to be worth it. */
const SIDES = 680;
/** How far screenshots run on past the end of the preview. */
const BEYOND = 20;

interface ShotProps {
  url: string;
  width: number;
  /** Where its middle goes, from the left. */
  middle: number;
  top?: number;
  /** The space it has to fill to the end. */
  height: number;
}

function Shot({ url, width, middle, top = 0, height }: ShotProps) {
  const shot = picture(url);
  return () => {
    const loaded = shot();
    if (!loaded?.size) return null;
    const shape = loaded.size[0] / loaded.size[1];
    const wide = Math.max(width, (height - top + BEYOND) * shape);
    return (
      <image
        class="absolute rounded-row"
        style={{
          ...enter(0, 24, 1, 260),
          inset: [top, null, null, middle - wide / 2],
          width: wide,
          height: wide / shape,
          boxShadow: { y: 6, blur: 24, color: "#00000040" },
        }}
        src={loaded.path}
        fit="cover"
      />
    );
  };
}

function Shots({ images: [first, second, third] }: { images: string[] }) {
  const [room, measure] = createSignal<[width: number, height: number]>([0, 0]);
  return (
    <view class="grow w-full" onLayout={(width, height) => measure([width, height])}>
      {() => {
        const [across, height] = room();
        if (!across) return null;
        const width = Math.min(WIDEST, across * SHARE);
        const sides = third && across >= SIDES;
        const beside = (url: string, by: 1 | -1) => (
          <Shot url={url} width={width * SMALLER} middle={across / 2 + by * width * 0.55} top={LOWER} height={height} />
        );
        return (
          <>
            {sides && beside(second!, -1)}
            {sides && beside(third!, 1)}
            <Shot url={first!} width={width} middle={across / 2} height={height} />
          </>
        );
      }}
    </view>
  );
}

/** A closer look at the one app a search is about. */
export function Preview({ item, show }: { item: Item; show: (item: Item) => void }) {
  const product = createProduct(item);
  const bare = () => product.known() && !product.images().length;
  return (
    <view
      class="grow flex-col items-center gap-6 rounded-group overflow-hidden"
      style={() => ({
        ...washed(item)(),
        minHeight: SHORTEST * textScale(),
        padding: [36, 24, bare() ? 36 : 0, 24],
        justify: bare() ? "center" : "start",
      })}
      accessibility={{ role: "button", label: item.name }}
      onClick={() => show(item)}
    >
      <view class="flex-col items-center gap-4 w-full shrink-0">
        <Artwork item={item} size={112} />
        <view class="flex-col items-center gap-1 w-full">
          <view class="text-page font-semibold text-center">{item.name}</view>
          {() =>
            product.summary() && (
              <view class="text-label text-center" style={{ color: colors.soft }}>
                {product.summary()}
              </view>
            )
          }
        </view>
        <Actions product={product} />
      </view>
      {() => !!product.images().length && <Shots images={product.images().map(({ url }) => url)} />}
    </view>
  );
}
