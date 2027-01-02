import { createMemo, createSignal, For, type Accessor } from "@lantharos/adler";
import { colors, createContextMenu, createTooltip, Icon } from "@lantharos/kontur";
import { squarify, type Rect } from "./squarify.ts";
import { openTile, tileMenu, type Tile } from "./tiles.ts";

const GAP = 4;
const INNER_GAP = 2;
const tones = [colors.accent, colors.tertiary, colors.secondary];
const nowhere: Rect = { x: 0, y: 0, w: 0, h: 0 };

export const toneOf = ({ kind, tone }: Tile) => (kind === "dir" || kind === "part" ? tones[tone]! : colors.muted);

const shrunk = ({ x, y, w, h }: Rect, by: number): Rect => ({
  x: x + by / 2,
  y: y + by / 2,
  w: Math.max(0, w - by),
  h: Math.max(0, h - by),
});

/** The largest things in a folder, drawn in it. */
function Inner({ tile, w, h }: { tile: Tile; w: number; h: number }) {
  const top = 50;
  if (!tile.inner.length || w < 90 || h < top + 34) return null;
  const rects = squarify(tile.inner, { x: 8, y: top, w: w - 16, h: h - top - 8 });
  return (
    <>
      {rects.map((rect) => {
        if (!rect) return null;
        const { x, y, w, h } = shrunk(rect, INNER_GAP);
        return (
          <view
            class="absolute rounded-small"
            style={{ inset: [y, null, null, x], width: w, height: h, background: toneOf(tile), opacity: 0.22 }}
          />
        );
      })}
    </>
  );
}

function Cell({ tile, rect }: { tile: Accessor<Tile>; rect: Accessor<Rect> }) {
  const opens = tile().kind === "dir";
  const plain = tile().kind === "file" || tile().kind === "other";
  const named = createMemo(() => rect().w > 84 && rect().h > 44);
  const { hover, tooltip } = createTooltip(() => `${tile().label} · ${tile().detail}`);
  const { onMenu, menu } = createContextMenu(() => tileMenu(tile()));
  return (
    <view
      class="absolute overflow-hidden group"
      style={() => {
        const { x, y, w, h } = rect();
        return { inset: [y, null, null, x], width: w, height: h, radius: Math.min(12, w / 3, h / 3) };
      }}
      accessibility={() => ({ role: opens ? "button" : "image", label: tile().label, value: tile().detail })}
      onHover={(over) => hover(over && !named())}
      onClick={opens ? () => openTile(tile()) : undefined}
      onMenu={onMenu}
    >
      <view
        class="absolute inset-0"
        style={() => ({
          background: toneOf(tile()),
          opacity: plain ? 0.14 : 0.28,
          groupHover: { opacity: opens ? 0.36 : undefined },
        })}
      />
      {() => <Inner tile={tile()} w={rect().w} h={rect().h} />}
      {() =>
        named() && (
          <view class="absolute flex-col px-3 pt-2.5" style={{ inset: [0, 0, null, 0] }}>
            <view class="items-center gap-2">
              {() => rect().w > 130 && <Icon name={tile().icon} size={15} color={toneOf(tile())} />}
              <view class="min-w-0 text-body font-medium truncate">{() => tile().label}</view>
            </view>
            <view class="text-caption text-muted truncate">{() => tile().detail}</view>
          </view>
        )
      }
      {tooltip}
      {menu}
    </view>
  );
}

const SHORTEST = 324;

/** What fills a folder, each thing as large as the room it takes. */
export function Treemap({ tiles }: { tiles: Accessor<Tile[]> }) {
  const [room, resize] = createSignal({ width: 0, height: 0 });
  const placed = createMemo(() => {
    const all = tiles();
    const sizes = all.map(({ size }) => size);
    const rects = squarify(sizes, { x: -GAP / 2, y: -GAP / 2, w: room().width + GAP, h: room().height + GAP });
    return new Map(all.map(({ key }, index) => [key, rects[index] && shrunk(rects[index], GAP)]));
  });
  return (
    <view class="grow shrink-0" style={{ minHeight: SHORTEST }} onLayout={(width, height) => resize({ width, height })}>
      <For each={tiles} by={({ key }) => key}>
        {(tile) => <Cell tile={tile} rect={() => placed().get(tile().key) ?? nowhere} />}
      </For>
    </view>
  );
}
