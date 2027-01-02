import { createSignal } from "@lantharos/adler";
import { colors, t } from "@lantharos/kontur";

const WIDTH = 24;
const GAP = 5;
/** Each finger of a right hand, from the thumb out: how tall it is, and how far down it starts. */
const FINGERS = [
  ["thumb", 54, 62],
  ["index-finger", 82, 14],
  ["middle-finger", 96, 0],
  ["ring-finger", 86, 10],
  ["little-finger", 64, 32],
] as const;
const PALM = { top: 88, height: 70 };

export const nameOf = (finger: string, inline = false) =>
  t("ui-finger-" + finger.replace(/-finger$/, "") + (inline ? ".inline" : ""));

interface HandsProps {
  /** The fingers that are added. */
  added: string[];
  /** The fingers the reader turned down. */
  refused: string[];
  choose: (finger: string) => void;
}

/** Two hands, whose fingers can be pressed. */
export function Hands({ added, refused, choose }: HandsProps) {
  const [under, point] = createSignal("");
  const hand = (side: "left" | "right") => {
    const order = side === "right" ? FINGERS : [...FINGERS].reverse();
    return (
      <view style={{ gap: GAP, height: PALM.top + PALM.height }}>
        <view
          class="absolute bg-control"
          style={{
            inset: [PALM.top, side === "left" ? WIDTH + GAP : 0, null, side === "right" ? WIDTH + GAP : 0],
            height: PALM.height,
            radius: 26,
          }}
        />
        {order.map(([part, height, top]) => {
          const finger = `${side}-${part}`;
          const has = added.includes(finger);
          const off = has || refused.includes(finger);
          return (
            <view
              class="shrink-0 justify-center"
              style={{
                width: WIDTH,
                height: part === "thumb" ? height : PALM.top + 16 - top,
                margin: [top, 0, 0, 0],
                radius: WIDTH / 2,
                padding: [9, 0, 0, 0],
                background: has ? colors.accent : colors.control,
                opacity: off && !has ? 0.45 : 1,
                hover: off ? undefined : { background: colors.accent },
              }}
              accessibility={{ role: "button", label: nameOf(finger), disabled: off }}
              onHover={(over) => point((now) => (over ? finger : now === finger ? "" : now))}
              onClick={() => !off && choose(finger)}
            />
          );
        })}
      </view>
    );
  };
  return (
    <view class="flex-col items-center gap-5 rounded-group bg-raised" style={{ padding: [28, 0, 18, 0] }}>
      <view style={{ gap: 44 }}>
        {hand("left")}
        {hand("right")}
      </view>
      <view class="text-body font-medium" style={{ height: 20 }}>
        {() => under() && nameOf(under())}
      </view>
    </view>
  );
}
