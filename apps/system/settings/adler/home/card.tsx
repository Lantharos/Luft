import { createMemo, createSignal, textScale, type Child } from "@lantharos/adler";
import { colors, Icon, Meter } from "@luft/kontur";
import type { Destination } from "../pages";
import { tint, type Tint } from "../shared/tints";

const GAP = 8;

/** Spreads tiles over rows that all reach both edges, however many there are. */
export function Rows({ items, columns, narrowest }: { items: () => Child[]; columns: number; narrowest: number }) {
  const [width, resize] = createSignal(0);
  const fitting = createMemo(() => {
    const room = Math.floor((width() + GAP) / (narrowest * textScale()));
    return Math.max(1, Math.min(columns, room));
  });
  return (
    <view class="flex-col gap-2" onLayout={resize}>
      {() => {
        const all = items();
        const rows = Math.ceil(all.length / fitting());
        const edge = (row: number) => Math.ceil((row * all.length) / rows);
        return Array.from({ length: rows }, (_, row) => (
          <view class="gap-2">
            {all.slice(edge(row), edge(row + 1)).map((tile) => (
              <view class="grow w-0 min-w-0 flex-col">{tile}</view>
            ))}
          </view>
        ));
      }}
    </view>
  );
}

export interface CardProps {
  id: Destination;
  icon: string;
  plate: Tint;
  title: string;
  detail?: string;
  /** How full or loud it is. */
  level?: number;
  /** Fills the card. */
  picture?: string | null;
  large?: boolean;
  onClick: () => void;
  children?: Child;
}

/** How one part of this computer is doing, which opens its page. */
export function Card({ icon, plate, title, detail, level, picture, large, onClick, children }: CardProps) {
  return (
    <view
      class="group flex-col grow rounded-group bg-raised hover:bg-hover overflow-hidden p-4 gap-3"
      style={{ pressed: { opacity: 0.84 }, minHeight: large ? 252 : 128 }}
      onClick={onClick}
      accessibility={{ role: "button", label: title }}
    >
      {picture && (
        <image class="absolute inset-0 w-full h-full rounded-group group-hover:opacity-90" src={picture} fit="cover" />
      )}
      <view class="size-8 shrink-0 items-center justify-center rounded-small" style={{ background: tint(plate) }}>
        <Icon name={icon} size={19} color="#ffffff" />
      </view>
      {children ?? <view class="grow" />}
      <view class="flex-col gap-px" style={picture ? { textShadow: { y: 1, blur: 6, color: "#00000099" } } : undefined}>
        {level !== undefined && (
          <view class="pb-2">
            <Meter label={title} fraction={() => level} />
          </view>
        )}
        <view class="truncate text-label font-semibold" style={{ color: picture ? "#ffffff" : colors.text }}>
          {title}
        </view>
        {detail && (
          <view class="truncate text-caption" style={{ color: picture ? "#ffffffde" : colors.muted }}>
            {detail}
          </view>
        )}
      </view>
    </view>
  );
}
