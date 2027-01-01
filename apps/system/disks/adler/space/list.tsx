import { colors, Icon } from "@luft/kontur";
import type { Tile } from "./tiles.ts";
import { toneOf } from "./treemap.tsx";

/** What fills a folder, the largest first. */
export function SizeList({ tiles, onOpen }: { tiles: Tile[]; onOpen: (tile: Tile) => void }) {
  const sorted = tiles.toSorted((a, b) => b.size - a.size);
  const most = sorted[0]?.size ?? 0;
  return (
    <view class="flex-col rounded-group bg-raised p-1" accessibility={{ role: "list" }}>
      {sorted.map((tile) => (
        <view
          class="items-center gap-3 px-3 rounded-row"
          style={{ height: 44, hover: { background: colors.hover } }}
          onClick={tile.kind === "dir" ? () => onOpen(tile) : undefined}
          accessibility={{ role: "listitem", label: tile.label, value: tile.detail }}
        >
          <Icon name={tile.icon} size={18} color={toneOf(tile)} />
          <view class="min-w-0 text-body font-medium truncate" style={{ width: "34%" }}>
            {tile.label}
          </view>
          <view class="grow h-1.5">
            <view
              class="h-full rounded-full"
              style={{ width: `${Math.max(1, (tile.size / most) * 100)}%`, background: toneOf(tile), opacity: 0.7 }}
            />
          </view>
          <view class="text-body text-muted tabular-nums text-right" style={{ width: 76 }}>
            {tile.detail}
          </view>
        </view>
      ))}
    </view>
  );
}
