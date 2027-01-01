import { createMemo, createSignal } from "@lantharos/adler";
import { colors, createTooltip, Icon } from "@luft/kontur";
import { squarify, type Rect } from "./squarify.ts";
import type { Tile } from "./tiles.ts";

const GAP = 4;
const INNER_GAP = 2;
const tones = [colors.accent, colors.tertiary, colors.secondary];

export const toneOf = ({ kind, tone }: Tile) => (kind === "dir" || kind === "part" ? tones[tone]! : colors.muted);

const shrunk = ({ x, y, w, h }: Rect, by: number): Rect => ({
  x: x + by / 2,
  y: y + by / 2,
  w: Math.max(0, w - by),
  h: Math.max(0, h - by),
});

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

interface TreemapProps {
  tiles: Tile[];
  height: number;
  onOpen: (tile: Tile) => void;
}

/** What fills a folder, each thing as large as the room it takes. */
export function Treemap({ tiles, height, onOpen }: TreemapProps) {
  const [width, resize] = createSignal(0);
  const rects = createMemo(() =>
    squarify(
      tiles.map(({ size }) => size),
      { x: -GAP / 2, y: -GAP / 2, w: width() + GAP, h: height + GAP },
    ),
  );
  return (
    <view class="shrink-0" style={{ height }} onLayout={resize}>
      {() =>
        tiles.map((tile, index) => {
          const rect = rects()[index];
          if (!rect) return null;
          const { x, y, w, h } = shrunk(rect, GAP);
          const tone = toneOf(tile);
          const { hover, tooltip } = createTooltip(`${tile.label} · ${tile.detail}`);
          return (
            <view
              class="absolute overflow-hidden rounded-row group"
              style={{ inset: [y, null, null, x], width: w, height: h, radius: Math.min(12, w / 3, h / 3) }}
              accessibility={{ role: tile.kind === "dir" ? "button" : "image", label: tile.label, value: tile.detail }}
              onHover={w > 84 && h > 44 ? undefined : hover}
              onClick={tile.kind === "dir" ? () => onOpen(tile) : undefined}
            >
              <view
                class="absolute inset-0"
                style={{
                  background: tone,
                  opacity: tile.kind === "file" || tile.kind === "other" ? 0.14 : 0.28,
                  groupHover: { opacity: tile.kind === "dir" ? 0.36 : undefined },
                }}
              />
              <Inner tile={tile} w={w} h={h} />
              {w > 84 && h > 44 && (
                <view class="absolute flex-col px-3 pt-2.5" style={{ inset: [0, 0, null, 0] }}>
                  <view class="items-center gap-2">
                    {w > 130 && <Icon name={tile.icon} size={15} color={tone} />}
                    <view class="min-w-0 text-body font-medium truncate">{tile.label}</view>
                  </view>
                  <view class="text-caption text-muted truncate">{tile.detail}</view>
                </view>
              )}
              {tooltip}
            </view>
          );
        })
      }
    </view>
  );
}
