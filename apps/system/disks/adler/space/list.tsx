import { createMemo, For, type Accessor } from "@lantharos/adler";
import { colors, createContextMenu, Icon, MenuButton, t } from "@lantharos/kontur";
import { openTile, tileMenu, type Tile } from "./tiles.ts";
import { toneOf } from "./treemap.tsx";

function Line({ tile, most }: { tile: Accessor<Tile>; most: Accessor<number> }) {
  const { onMenu, menu } = createContextMenu(() => tileMenu(tile()));
  const { kind, icon, label, name } = tile();
  const opens = kind === "dir";
  return (
    <view
      class="items-center gap-3 pl-3 pr-1.5 rounded-row"
      style={{ height: 44, hover: { background: colors.hover } }}
      onClick={opens ? () => openTile(tile()) : undefined}
      onMenu={onMenu}
      accessibility={() => ({ role: opens ? "button" : "listitem", label, value: tile().detail })}
    >
      <Icon name={icon} size={18} color={() => toneOf(tile())} />
      <view class="min-w-0 text-body font-medium truncate" style={{ width: "34%" }}>
        {() => tile().label}
      </view>
      <view class="grow h-1.5">
        <view
          class="h-full rounded-full"
          style={() => ({
            width: `${Math.max(1, (tile().size / most()) * 100)}%`,
            background: toneOf(tile()),
            opacity: 0.7,
          })}
        />
      </view>
      <view class="text-body text-muted tabular-nums text-right" style={{ width: 76 }}>
        {() => tile().detail}
      </view>
      <view class="shrink-0" style={{ width: 32 }}>
        {name && <MenuButton icon="ellipsis" label={t("disks-more", { name: label })} groups={() => tileMenu(tile())} />}
      </view>
      {menu}
    </view>
  );
}

/** What fills a folder, the largest first. */
export function SizeList({ tiles }: { tiles: Accessor<Tile[]> }) {
  const sorted = createMemo(() => tiles().toSorted((a, b) => b.size - a.size));
  const most = () => sorted()[0]?.size || 1;
  return (
    <view class="flex-col rounded-group bg-raised p-1" accessibility={{ role: "list" }}>
      <For each={sorted} by={({ key }) => key}>
        {(tile) => <Line tile={tile} most={most} />}
      </For>
    </view>
  );
}
