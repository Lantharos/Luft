import { createSignal, tone } from "@lantharos/adler";
import { colors, Icon, t } from "@lantharos/kontur";

const WIDTH = 146;
const HEIGHT = 178;
const TIP = 24;

/** The fingers of a right hand: where each tip is, where it starts, and how thick it is. */
const FINGERS = [
  { part: "thumb", tip: [18, 104], root: [58, 142], thick: 25 },
  { part: "index-finger", tip: [52, 42], root: [54, 108], thick: 23 },
  { part: "middle-finger", tip: [77, 26], root: [77, 108], thick: 23 },
  { part: "ring-finger", tip: [102, 37], root: [100, 108], thick: 23 },
  { part: "little-finger", tip: [126, 63], root: [121, 116], thick: 21 },
] as const;

const silhouette = (ink: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}"><g fill="${ink}" stroke="${ink}" stroke-linecap="round"><path stroke="none" d="M43 100h88v34c0 24-14 34-16 44H62c-4-12-19-22-19-44z"/>${FINGERS.map(
    ({ tip, root, thick }) =>
      `<line x1="${root[0]}" y1="${root[1]}" x2="${tip[0]}" y2="${tip[1]}" stroke-width="${thick}"/>`,
  ).join("")}</g></svg>`;

const mirrored = (drawing: string) =>
  drawing.replace("<g ", `<g transform="translate(${WIDTH} 0) scale(-1 1)" `);

type Part = (typeof FINGERS)[number]["part"];
type Named<Finger extends string> = Finger extends `${infer Name}-finger` ? Name : Finger;

export function nameOf(finger: string, inline = false) {
  const name = finger.replace(/-finger$/, "") as `${"left" | "right"}-${Named<Part>}`;
  return t(inline ? `ui-finger-${name}.inline` : `ui-finger-${name}`);
}

interface HandsProps {
  /** The fingers that are added. */
  added: string[];
  /** The fingers the reader turned down. */
  refused: string[];
  choose: (finger: string) => void;
}

/** Two hands, whose fingertips can be pressed. */
export function Hands({ added, refused, choose }: HandsProps) {
  const [under, point] = createSignal("");
  const hand = (side: "left" | "right") => (
    <view style={{ width: WIDTH, height: HEIGHT }}>
      <image
        class="absolute inset-0 size-full"
        style={{ opacity: 0.14 }}
        src={() => (side === "left" ? mirrored(silhouette(tone(colors.text))) : silhouette(tone(colors.text)))}
      />
      {FINGERS.map(({ part, tip: [x, y] }) => {
        const finger = `${side}-${part}`;
        const has = added.includes(finger);
        const off = has || refused.includes(finger);
        const middle = side === "left" ? WIDTH - x : x;
        return (
          <view
            class="absolute items-center justify-center rounded-full"
            style={{
              round: true,
              inset: [y - TIP / 2, null, null, middle - TIP / 2],
              width: TIP,
              height: TIP,
              background: has ? colors.accent : colors.controlHover,
              opacity: off && !has ? 0 : 1,
              hover: off ? undefined : { background: colors.accent },
            }}
            accessibility={{ role: "button", label: nameOf(finger), disabled: off }}
            onHover={(over) => point((now) => (over ? finger : now === finger ? "" : now))}
            onClick={() => !off && choose(finger)}
          >
            {has && <Icon name="check" size={14} color={colors.accentText} />}
          </view>
        );
      })}
    </view>
  );
  return (
    <view
      class="flex-col items-center rounded-group bg-raised overflow-hidden"
      style={{ padding: [20, 0, 0, 0], gap: 14 }}
    >
      <view class="text-body font-medium" style={{ height: 20 }}>
        {() => under() && nameOf(under())}
      </view>
      <view style={{ gap: 24 }}>
        {hand("left")}
        {hand("right")}
      </view>
    </view>
  );
}
