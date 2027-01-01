import { createSignal, textScale } from "@lantharos/adler";
import { colors, Icon } from "@luft/kontur";
import { isProtected } from "../format.ts";
import { space } from "../state/drives.ts";
import { folder, parts, reclaim } from "../state/sample.ts";
import { Reclaiming } from "./reclaim.tsx";
import { folderTiles, partTiles, type Tile } from "./tiles.ts";
import { toneOf, Treemap } from "./treemap.tsx";

const HEIGHT = 336;
const LIST = 244;
const BESIDE = 620;

interface ListProps {
  tiles: Tile[];
  lit: () => string | null;
  light: (key: string | null) => void;
  onOpen: (tile: Tile) => void;
}

function Sizes({ tiles, lit, light, onOpen }: ListProps) {
  return (
    <view class="flex-col">
      {tiles.map((tile) => (
        <view
          class="items-center gap-2.5 px-3 rounded-row"
          style={() => ({ height: 42, background: lit() === tile.key ? colors.hover : undefined })}
          onHover={(over) => light(over ? tile.key : null)}
          onClick={tile.kind === "dir" ? () => onOpen(tile) : undefined}
          accessibility={{ role: "listitem", label: tile.label, value: tile.detail }}
        >
          <Icon name={tile.icon} size={17} color={toneOf(tile)} />
          <view class="grow min-w-0 text-body truncate">{tile.label}</view>
          <view class="shrink-0 text-caption text-muted tabular-nums">{tile.detail}</view>
        </view>
      ))}
    </view>
  );
}

export function SpacePage() {
  const [opened, open] = createSignal(false);
  const [lit, light] = createSignal<string | null>(null);
  const [width, resize] = createSignal(0);
  const beside = () => width() >= BESIDE * textScale();
  const tiles = () => (isProtected(space()!) && !opened() ? partTiles(parts) : folderTiles(folder));
  return (
    <view class="flex-col gap-7" onLayout={resize}>
      {() => {
        const shown = tiles();
        const both = { tiles: shown, lit, light, onOpen: () => open(true) };
        return (
          <view style={() => ({ direction: beside() ? "row" : "column", gap: 12 })}>
            <view class="flex-col" style={() => (beside() ? { grow: 1, width: 0 } : {})}>
              <Treemap {...both} height={HEIGHT} />
            </view>
            <view class="flex-col shrink-0" style={() => (beside() ? { width: LIST } : {})}>
              <Sizes {...both} />
            </view>
          </view>
        );
      }}
      <Reclaiming reclaim={reclaim} />
    </view>
  );
}
