import { tone, type Child, type Color } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";

/** How far the controls are from what they belong to. */
export const attachedGap = 8;
const GAP = attachedGap;

export interface Placed {
  left: number;
  width: number;
}

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function mixed(color: Color, under: Color, share: number) {
  const [over, base] = [channels(tone(color)), channels(tone(under))];
  const mix = over.map((channel, at) => Math.round(channel * share + base[at]! * (1 - share)));
  return `#${mix.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/** What a picked piece and its controls share, solid so that they join without a seam. */
export const picked = () => mixed(colors.accent, colors.surface, 0.2);

/** Where the controls of a piece go: centered on it, as wide as it or wider, and never past the ends of the room. */
export function beside(piece: Placed, wanted: number, room: number, corner = 12): Placed {
  const snap = corner + GAP;
  const width = Math.min(room, Math.max(wanted, piece.width));
  const middle = piece.left + (piece.width - width) / 2;
  const centered = middle < snap ? 0 : middle + width > room - snap ? room - width : middle;
  const right = piece.left + piece.width;
  if (Math.abs(centered - piece.left) < snap) return { left: Math.min(piece.left, room - width), width };
  if (Math.abs(centered + width - right) < snap) return { left: Math.max(0, right - width), width };
  return { left: centered, width };
}

/** The inside corner between a piece and controls that reach past it. */
function Fillet({ left, above, mirrored }: { left: number; above?: boolean; mirrored?: boolean }) {
  const [x, y] = [mirrored ? 0 : GAP, above ? 0 : GAP];
  const [acrossX, acrossY] = [GAP - x, GAP - y];
  const sweep = !!mirrored === !!above ? 0 : 1;
  const path = `M${x} ${acrossY}V${y}H${acrossX}A${GAP} ${GAP} 0 0 ${sweep} ${x} ${acrossY}Z`;
  return (
    <image
      class="absolute"
      style={{ inset: above ? [null, null, -GAP, left] : [-GAP, null, null, left], width: GAP, height: GAP }}
      src={() =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="${GAP}" height="${GAP}"><path fill="${picked()}" d="${path}"/></svg>`
      }
    />
  );
}

interface AttachedProps {
  piece: () => Placed;
  controls: () => Placed;
  /** Whether the controls are above the piece instead of under it. */
  above?: boolean;
  /** How round the piece is. */
  corner?: number;
  children: Child;
}

/** The controls of a picked piece, grown out of it. Put it `attachedGap` away from the piece. */
export function Attached({ piece, controls, above = false, corner = 12, children }: AttachedProps) {
  const reach = -GAP - corner;
  return (
    <view class="flex-col" style={() => ({ margin: [0, 0, 0, controls().left], width: controls().width })}>
      <view class="absolute inset-0 rounded-row" style={() => ({ background: picked() })} />
      <view
        class="absolute"
        style={() => {
          const left = piece().left - controls().left;
          return {
            inset: above ? [null, null, reach, left] : [reach, null, null, left],
            width: piece().width,
            height: GAP + corner * 2,
            background: picked(),
          };
        }}
      />
      {() => {
        const start = piece().left - controls().left;
        const end = controls().width - start - piece().width;
        return (
          <>
            {start >= corner + GAP && <Fillet left={start - GAP} above={above} />}
            {end >= corner + GAP && <Fillet left={start + piece().width} above={above} mirrored />}
          </>
        );
      }}
      {children}
    </view>
  );
}
