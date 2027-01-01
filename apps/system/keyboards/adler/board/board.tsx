import { createMemo, createSignal, type Accessor, type Child } from "@lantharos/adler";
import { Attached, attachedGap, beside, colors, enter, t } from "@luft/kontur";
import { type Levels } from "../types.ts";
import { capColor, Face, TallEnter } from "./cap.tsx";
import { caps, HEIGHT, rowTop, TOP, WIDTH, type Cap, type Geometry } from "./geometry.ts";

const GAP = 5;
const CORNER = 8;
/** The last row whose controls hang under it. The ones of lower rows stand above them. */
const LOWEST_ABOVE = 3;

interface BoardProps {
  geometry: Accessor<Geometry>;
  levels: (name: string) => Levels;
  underneath?: (name: string) => Levels;
  layer: Accessor<number | null>;
  /** What’s written on a key that types nothing. */
  label: (cap: Cap) => string;
  selected: Accessor<string | null>;
  pressed: (name: string) => boolean;
  /** Left out for the keys nothing can be done about. */
  onPress: (cap: Cap) => (() => void) | undefined;
  /** What can be done about the picked key. */
  panel: (name: string) => { width: number; content: Child };
}

/** A keyboard to read and to change. What can be done about the key that’s picked hangs from it. */
export function Board(props: BoardProps) {
  const [width, resize] = createSignal(0);
  const unit = () => (width() + GAP) / WIDTH;
  const shown = createMemo(() => caps(props.geometry()));
  const box = ({ x, y, width: wide, enter: tall }: Cap) => ({
    left: Math.round(x * unit()),
    top: Math.round(rowTop(y) * unit()),
    width: Math.round(wide * unit() - GAP),
    height: Math.round((y ? (tall ? 2 : 1) : TOP) * unit() - GAP),
  });

  const key = (cap: Cap) => {
    const types = !cap.label;
    const press = props.onPress(cap);
    const selected = () => props.selected() === cap.name;
    const pressed = () => props.pressed(cap.name);
    const at = box(cap);
    const ink = () => (pressed() && !selected() ? colors.accentText : types ? colors.text : colors.muted);
    return (
      <view
        class="absolute overflow-hidden"
        style={() => ({
          x: at.left,
          y: at.top,
          width: at.width,
          height: at.height,
          radius: CORNER,
          color: ink(),
          ...(cap.enter ? {} : { background: capColor({ selected: selected(), pressed: pressed(), types }) }),
          hover:
            press && !selected() && !pressed() ? { background: types ? colors.controlHover : colors.hover } : undefined,
        })}
        focusable={!!press}
        accessibility={() => ({
          role: press ? "button" : "group",
          label: types ? props.levels(cap.name)[0].text : props.label(cap),
          checked: selected(),
        })}
        onClick={press}
      >
        {cap.enter && (
          <TallEnter
            width={at.width}
            height={at.height}
            step={Math.round(unit() / 4)}
            turn={Math.round(unit() - GAP)}
            color={() => capColor({ selected: selected(), pressed: pressed(), types })}
          />
        )}
        {types ? (
          <Face
            levels={() => props.levels(cap.name)}
            underneath={props.underneath && (() => props.underneath!(cap.name))}
            layer={props.layer}
            size={Math.min(18, unit() * 0.29)}
            lit={() => pressed() && !selected()}
          />
        ) : (
          <view
            class="absolute inset-0"
            style={{
              padding: cap.y ? [0, 4, 7, 9 + (cap.enter ? Math.round(unit() / 4) : 0)] : undefined,
              align: cap.y ? "end" : "center",
              justify: cap.y ? "start" : "center",
            }}
          >
            <view class="text-caption truncate" style={{ fontSize: Math.min(12.5, unit() * 0.205) }}>
              {() => props.label(cap)}
            </view>
          </view>
        )}
      </view>
    );
  };

  const controls = () => {
    const name = props.selected();
    const cap = name && shown().find((each) => each.name === name);
    if (!cap || !width()) return null;
    const at = box(cap);
    const { width: wanted, content } = props.panel(cap.name);
    const above = cap.y > LOWEST_ABOVE;
    const height = Math.round(HEIGHT * unit() - GAP);
    return (
      <view
        class="absolute flex-col"
        style={{
          ...enter(0, above ? 6 : -6, 1, 180),
          inset: above
            ? [null, 0, height - at.top + attachedGap, 0]
            : [at.top + at.height + attachedGap, 0, null, 0],
        }}
      >
        <Attached
          piece={() => at}
          controls={() => beside(at, wanted, Math.round(width()), CORNER)}
          corner={CORNER}
          above={above}
        >
          {content}
        </Attached>
      </view>
    );
  };

  return (
    <view class="shrink-0" onLayout={resize} style={() => ({ height: Math.round(HEIGHT * unit() - GAP) })}>
      {() => width() > 0 && (
        <view class="absolute inset-0" focusGroup accessibility={{ role: "group", label: t("keyboards-keyboard") }}>
          {shown().map(key)}
        </view>
      )}
      {controls}
    </view>
  );
}
