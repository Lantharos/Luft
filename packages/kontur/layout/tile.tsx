import { createMemo, createSignal, textScale, type Accessor, type Child, type Color, type Style } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";

const GAP = 8;

/** How a tile that can be pressed answers the pointer. */
export const reacts = (disabled: boolean): Style =>
  disabled ? { opacity: 0.5 } : { hover: { background: colors.hover }, pressed: { background: colors.selected } };

interface TilesProps {
  children: Child[];
  columns?: number;
  narrowest?: number;
  /** Widens the tiles of a short row, so that every row reaches both edges. */
  fill?: boolean;
}

/** Lines tiles up in columns that reach both edges. */
export function Tiles({ children, columns = 2, narrowest = 220, fill }: TilesProps) {
  const [width, resize] = createSignal(0);
  const tiles = children.filter(Boolean);
  const count = createMemo(() => Math.max(1, Math.min(columns, Math.floor((width() + GAP) / (narrowest * textScale())))));
  const beside = (index: number) => {
    if (!fill) return count();
    const rows = Math.ceil(tiles.length / count());
    const start = (row: number) => Math.ceil((row * tiles.length) / rows);
    const row = Array.from({ length: rows }, (_, row) => row).findLast((row) => start(row) <= index)!;
    return start(row + 1) - start(row);
  };
  const share = (index: number) => Math.max(0, (width() - GAP * (beside(index) - 1)) / beside(index));
  return (
    <view class="flex-wrap" style={{ gap: GAP }} onLayout={resize}>
      {tiles.map((tile, index) => (
        <view class="flex-col shrink-0" style={() => ({ width: Math.floor(share(index) * 100) / 100 })}>
          {tile}
        </view>
      ))}
    </view>
  );
}

interface NavTileProps {
  label: string;
  value?: Child;
  icon?: string;
  /** The colour behind the icon. */
  plate?: Color;
  leading?: Child;
  trailing?: Child;
  disabled?: Flag;
  onClick: () => void;
}

/** Opens a page, and says how things stand there. */
export function NavTile({ label, value, icon, plate = colors.control, leading, trailing, disabled, onClick }: NavTileProps) {
  const off = () => active(disabled);
  return (
    <view
      class="grow items-center gap-3 pl-3.5 pr-4 rounded-group bg-raised"
      style={() => ({ minHeight: 60, ...reacts(off()) })}
      accessibility={() => ({ role: "button", label, disabled: off() })}
      onClick={() => !off() && onClick()}
    >
      {leading ??
        (icon && (
          <view class="size-[30px] shrink-0 rounded-small items-center justify-center" style={{ background: plate }}>
            <Icon name={icon} size={17} color={plate === colors.control ? colors.text : "#ffffff"} />
          </view>
        ))}
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-body font-medium truncate">{label}</view>
        {value !== undefined && <view class="text-caption text-muted truncate">{value}</view>}
      </view>
      {trailing ?? <Icon name="chevron-right" size={14} color={colors.muted} />}
    </view>
  );
}

interface OptionTileProps {
  label: string;
  selected: Accessor<boolean>;
  onClick: () => void;
  /** Brings the picture closer to the edges, for one with a background of its own. */
  framed?: boolean;
  /** A button of its own beside the label, such as a menu. */
  action?: Child;
  disabled?: Flag;
  children: Child;
}

/** One of a few choices best shown as a picture. */
export function OptionTile({ label, selected, onClick, framed, action, disabled, children }: OptionTileProps) {
  const off = () => active(disabled);
  return (
    <view
      class="grow flex-col items-center rounded-group bg-raised"
      style={() => ({
        padding: framed ? [8, 8, 10, 8] : [16, 12, 12, 12],
        gap: 10,
        ...reacts(off()),
      })}
      accessibility={() => ({ role: "radio", label, checked: selected(), disabled: off() })}
      onClick={() => !off() && onClick()}
    >
      <view class="grow w-full items-center justify-center" style={{ minHeight: 40 }}>
        {children}
      </view>
      <view class="w-full items-center justify-center" style={{ height: 20, padding: action ? [0, 30, 0, 30] : undefined }}>
        <view class="text-body font-medium truncate" style={() => ({ color: selected() ? colors.text : colors.muted })}>
          {label}
        </view>
        {action && <view style={{ position: "absolute", inset: [-7, -4, null, null] }}>{action}</view>}
      </view>
      {() =>
        selected() && (
          <view class="absolute inset-0 rounded-group" style={{ borderWidth: 2, borderColor: colors.accent }} />
        )
      }
    </view>
  );
}
