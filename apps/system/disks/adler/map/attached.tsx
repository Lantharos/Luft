import type { Child } from "@lantharos/adler";
import type { Placed } from "./fit.ts";
import { picked } from "./tint.ts";

export const GAP = 8;
const CORNER = 12;
const SNAP = CORNER + GAP;

/** Where the controls of a piece go: under it, as wide as it or wider, and never past the drive’s ends. */
export function under(piece: Placed, wanted: number, room: number): Placed {
  const width = Math.min(room, Math.max(wanted, piece.width));
  const middle = piece.left + (piece.width - width) / 2;
  const centered = middle < SNAP ? 0 : middle + width > room - SNAP ? room - width : middle;
  const right = piece.left + piece.width;
  if (Math.abs(centered - piece.left) < SNAP) return { left: Math.min(piece.left, room - width), width };
  if (Math.abs(centered + width - right) < SNAP) return { left: Math.max(0, right - width), width };
  return { left: centered, width };
}

function Fillet({ left, top, mirrored }: { left: number; top: number; mirrored?: boolean }) {
  const path = mirrored ? `M0 0V${GAP}H${GAP}A${GAP} ${GAP} 0 0 1 0 0Z` : `M${GAP} 0V${GAP}H0A${GAP} ${GAP} 0 0 0 ${GAP} 0Z`;
  return (
    <image
      class="absolute"
      style={{ inset: [top, null, null, left], width: GAP, height: GAP }}
      src={() =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="${GAP}" height="${GAP}"><path fill="${picked()}" d="${path}"/></svg>`
      }
    />
  );
}

interface AttachedProps {
  piece: () => Placed;
  controls: () => Placed;
  /** How tall the piece is. */
  height: number;
  children: Child;
}

/** The controls of the picked piece, grown out of it. */
export function Attached({ piece, controls, height, children }: AttachedProps) {
  const top = height + GAP;
  return (
    <view class="flex-col" style={() => ({ margin: [top, 0, 0, controls().left], width: controls().width })}>
      <view class="absolute inset-0 rounded-row" style={() => ({ background: picked() })} />
      <view
        class="absolute"
        style={() => ({
          inset: [-GAP - CORNER, null, null, piece().left - controls().left],
          width: piece().width,
          height: GAP + CORNER * 2,
          background: picked(),
        })}
      />
      {() => {
        const start = piece().left - controls().left;
        const end = controls().left + controls().width - piece().left - piece().width;
        return (
          <>
            {start >= SNAP && <Fillet left={start - GAP} top={-GAP} />}
            {end >= SNAP && <Fillet left={start + piece().width} top={-GAP} mirrored />}
          </>
        );
      }}
      {children}
    </view>
  );
}
