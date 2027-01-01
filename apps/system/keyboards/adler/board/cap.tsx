import { createMemo, tone, type Accessor } from "@lantharos/adler";
import { colors, picked } from "@luft/kontur";
import type { Levels, Sign } from "../types.ts";
import { ALTGR, glyph, isLetter, SHIFT, typedLevel } from "./levels.ts";

const INSET = 9;
const LINE = 1.15;

interface GlyphProps {
  symbol: Sign;
  size: number;
  /** Only there to tell which key it is. */
  faint?: boolean;
  /** Typed with AltGr, and second to what the key types without it. */
  lesser?: boolean;
  /** On a key that’s lit up. */
  lit?: boolean;
}

export function Glyph({ symbol, size, faint, lesser, lit }: GlyphProps) {
  const named = symbol.kind === "function";
  return (
    <view
      class="text-center"
      style={{
        fontSize: named ? Math.min(11, size * 0.6) : size,
        lineHeight: LINE,
        fontWeight: 500,
        opacity: faint ? 0.3 : 1,
        color: lit ? colors.accentText : symbol.kind === "dead" ? colors.secondary : lesser ? colors.muted : colors.text,
      }}
    >
      {glyph(symbol)}
    </view>
  );
}

interface FaceProps {
  levels: Accessor<Levels>;
  /** The one level to show, or null for all of them. */
  layer: Accessor<number | null>;
  /** What the key types without a dead key before it, shown where that one changes nothing. */
  underneath?: Accessor<Levels>;
  size: number;
  lit: Accessor<boolean>;
}

/** What’s written on a key: one level in the middle, or each in the corner it’s in on a real key. */
export function Face({ levels, layer, underneath, size, lit }: FaceProps) {
  return () => {
    const keys = levels();
    const only = layer();
    if (underneath && keys.every(({ kind }) => kind === "empty")) {
      return (
        <view class="absolute inset-0 items-center justify-center">
          <Glyph symbol={underneath()[only ?? 0]!} size={size} faint={!lit()} lit={lit()} />
        </view>
      );
    }
    if (only !== null) {
      const at = typedLevel(keys, only);
      const symbol = keys[at]!;
      return (
        symbol.kind !== "empty" && (
          <view class="absolute inset-0 items-center justify-center">
            <Glyph symbol={symbol} size={size * 1.35} faint={at !== only} lit={lit()} />
          </view>
        )
      );
    }
    const corner = (level: number, lesser = false, large = false) =>
      keys[level]!.kind !== "empty" && (
        <Glyph symbol={keys[level]!} size={large ? size * 1.15 : lesser ? size * 0.86 : size} lesser={lesser} />
      );
    const letter = isLetter(keys);
    const adds = (level: number) => keys[level]!.keysym !== keys[level - ALTGR]!.keysym;
    return (
      <view class="absolute inset-0 justify-between" style={{ padding: [4, INSET, 4, INSET] }}>
        <view class="flex-col justify-between items-start">
          {corner(SHIFT, false, letter)}
          {!letter && corner(0)}
        </view>
        <view class="flex-col justify-between items-end">
          <view>{adds(SHIFT + ALTGR) && corner(SHIFT + ALTGR, true)}</view>
          <view>{adds(ALTGR) && corner(ALTGR, true)}</view>
        </view>
      </view>
    );
  };
}

interface EnterProps {
  width: number;
  height: number;
  /** How far the lower part is in from the left. */
  step: number;
  /** Where the upper part ends. */
  turn: number;
  color: Accessor<Parameters<typeof tone>[0]>;
}

/** The Enter key that reaches over two rows. */
export function TallEnter({ width: w, height: h, step: s, turn: t, color }: EnterProps) {
  const r = 8;
  const path = `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${s + r}Q${s} ${h} ${s} ${h - r}V${t + r}Q${s} ${t} ${s - r} ${t}H${r}Q0 ${t} 0 ${t - r}V${r}Q0 0 ${r} 0Z`;
  const src = createMemo(() => {
    const fill = tone(color());
    const opacity = fill.length > 7 ? parseInt(fill.slice(7), 16) / 255 : 1;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="${path}" fill="${fill.slice(0, 7)}" fill-opacity="${opacity}"/></svg>`;
  });
  return <image class="absolute" style={{ inset: [0, null, null, 0], width: w, height: h }} src={src} />;
}

export const capColor = (state: { selected: boolean; pressed: boolean; types: boolean }) =>
  state.selected ? picked() : state.pressed ? colors.accent : state.types ? colors.control : colors.raised;
