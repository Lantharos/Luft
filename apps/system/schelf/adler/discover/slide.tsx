import { createMemo, textScale, type Accessor } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { enter, t } from "@lantharos/kontur";
import { deepOf } from "../browse/wash.ts";
import { Artwork, saying, SCREEN } from "../browse/tiles.tsx";
import type { Item } from "../catalog.ts";
import { cover, picture, tint } from "../store/media/pictures.ts";

/** How tall what’s featured is. */
export const HEIGHT = 300;
/** The least room the words take. */
const WORDS = 330;
/** How far the edge between the words and the picture curves into the picture. */
const CURVE = 40;
const CIRCLE = 2.2 * HEIGHT;
/** How wide an app’s window is at least, and how far down it starts before it runs out of the corner. */
const WINDOW = 520;
const PEEK = 44;

/** The video that’s shown last. */
const played = feed<string>("schelf.clip");

const Clip = () => (
  <image class="absolute inset-0 size-full" style={enter(0, 0, 1, 300)} src="frame:schelf.clip" fit="cover" />
);

function Scene({ item, color, width }: { item: Item; color: Accessor<string>; width: Accessor<number> }) {
  const span = () => Math.max(0, Math.min(HEIGHT * SCREEN, width() - WORDS * textScale()));
  const shot = picture(cover(item)!);
  if (item.kind === "app" && !item.video)
    return () => {
      const loaded = shot();
      if (!loaded?.size) return null;
      const [across, down] = loaded.size;
      return (
        <image
          class="absolute rounded-group -rotate-3"
          style={() => {
            const start = WORDS * textScale() + PEEK / 2;
            const wide = Math.max(WINDOW, width() - start);
            return { inset: [PEEK, null, null, start], width: wide, height: (wide * down) / across };
          }}
          src={loaded.path}
          fit="cover"
        />
      );
    };
  return (
    <view class="absolute" style={() => ({ inset: [0, 0, 0, null], width: span() })}>
      <image class="absolute inset-0 size-full" src={() => shot()?.path ?? ""} fit="cover" />
      {item.video && (() => played() === item.video && <Clip />)}
      <view
        class="absolute rounded-full"
        style={() => ({
          inset: [(HEIGHT - CIRCLE) / 2, null, null, CURVE - CIRCLE],
          width: CIRCLE,
          height: CIRCLE,
          background: color(),
        })}
      />
    </view>
  );
}

interface SlideProps {
  item: Item;
  /** How long it takes to cover the one before it, or nothing for the first. */
  fade?: number;
  width: Accessor<number>;
  show: (item: Item) => void;
}

/** One featured app, filling the spotlight. */
export function Slide({ item, fade, width, show }: SlideProps) {
  const hue = tint(item.icon);
  const color = createMemo(() => deepOf(item.brandColor, hue()));
  const entrance = fade ? enter(0, 0, 1, fade) : {};
  return (
    <view class="absolute inset-0" style={() => ({ ...entrance, background: color() })}>
      <Scene item={item} color={color} width={width} />
      <view
        class="absolute left-0 top-0 h-full flex-col justify-center items-start pl-8 pb-5"
        style={() => ({ width: WORDS * textScale() })}
      >
        <Artwork item={item} size={64} />
        <view class="text-white text-page font-semibold mt-3 mb-1">{item.name}</view>
        <view class="text-white/85 text-label">{saying(item)}</view>
        <view
          class="bg-white hover:bg-[#ebebeb] active:bg-[#dcdcdc] rounded-full px-5 h-9 mt-5 justify-center items-center"
          onClick={() => show(item)}
          accessibility={{ role: "button", label: t("discover-show") }}
        >
          <view class="text-[#2c2835] text-body font-semibold">{t("discover-show")}</view>
        </view>
      </view>
    </view>
  );
}
