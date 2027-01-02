import {
  createEffect,
  createMemo,
  createSignal,
  focusNode,
  type Accessor,
  type AdlerNode,
  type Child,
  type Key,
} from "@lantharos/adler";
import { Attached, attachedGap, beside, colors, enter, t } from "@lantharos/kontur";
import type { Geometry } from "../commands.ts";
import { capColor, Face, TallEnter } from "./cap.tsx";
import { caps, HEIGHT, WIDTH, type Cap } from "./geometry.ts";
import type { Levels } from "./levels.ts";

const GAP = 5;
const CORNER = 8;
/** The last row whose controls hang under it. The ones of lower rows stand above them. */
const LOWEST_ABOVE = 2;

interface BoardProps {
  geometry: Accessor<Geometry>;
  levels: (name: string) => Levels;
  /** What to show faintly on a key that has nothing else to show. */
  underneath?: (name: string) => Levels | null;
  layer: Accessor<number | null>;
  /** What’s written on a key that types nothing. */
  label?: (cap: Cap) => string;
  selected?: Accessor<string | null>;
  pressed?: (name: string) => boolean;
  /** Left out for the keys nothing can be done about. */
  onPress?: (cap: Cap) => (() => void) | undefined;
  onKey?: (key: Key) => boolean | void;
  /** What can be done about the picked key. */
  panel?: (name: string) => { width: number; content: Child };
}

/** A keyboard to read and to change. What can be done about the key that’s picked hangs from it. */
export function Board(props: BoardProps) {
  const [width, resize] = createSignal(0);
  const unit = () => (width() + GAP) / WIDTH;
  const shown = createMemo(() => caps(props.geometry()));
  const nodes = new Map<string, AdlerNode>();
  const picked = () => props.selected?.() ?? null;
  const box = ({ x, y, width: wide, enter: tall }: Cap) => ({
    left: Math.round(x * unit()),
    top: Math.round(y * unit()),
    width: Math.round(wide * unit() - GAP),
    height: Math.round((tall ? 2 : 1) * unit() - GAP),
  });

  const key = (cap: Cap) => {
    const types = !cap.label;
    const press = props.onPress?.(cap);
    const levels = createMemo(() => props.levels(cap.name));
    const underneath = props.underneath && createMemo(() => props.underneath!(cap.name));
    const selected = createMemo(() => picked() === cap.name);
    const pressed = createMemo(() => !!props.pressed?.(cap.name));
    const label = () => props.label?.(cap) ?? "";
    const at = box(cap);
    const labelSize = (text: string, width: number) =>
      Math.max(9, Math.min(12.5, unit() * 0.205, (width - 12) / (text.length * 0.68)));
    const ink = () => (pressed() && !selected() ? colors.accentText : types ? colors.text : colors.muted);
    const node = (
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
          label: types ? levels()[0].text : label(),
          checked: selected(),
        })}
        onFocusKey={press && props.onKey}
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
            levels={levels}
            underneath={underneath}
            layer={props.layer}
            size={Math.min(18, unit() * 0.29)}
            lit={() => pressed() && !selected()}
          />
        ) : (
          <view
            class="absolute inset-0 items-end"
            style={{ padding: [0, 3, 7, 9 + (cap.enter ? Math.round(unit() / 4) : 0)] }}
          >
            <view class="text-caption truncate" style={() => ({ fontSize: labelSize(label(), at.width) })}>
              {label}
            </view>
          </view>
        )}
      </view>
    ) as AdlerNode;
    nodes.set(cap.name, node);
    return node;
  };

  createEffect(() => {
    const node = nodes.get(picked() ?? "");
    if (node && props.onKey) focusNode(node);
  });

  const controls = () => {
    const name = picked();
    const cap = name && shown().find((each) => each.name === name);
    if (!cap || !width() || !props.panel) return null;
    const at = box(cap);
    const { width: wanted, content } = props.panel(cap.name);
    const above = cap.y > LOWEST_ABOVE;
    const height = Math.round(HEIGHT * unit() - GAP);
    return (
      <view
        class="absolute flex-col"
        style={{
          ...enter(0, above ? 6 : -6, 1, 180),
          inset: above ? [null, 0, height - at.top + attachedGap, 0] : [at.top + at.height + attachedGap, 0, null, 0],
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
      {() =>
        width() > 0 && (
          <view class="absolute inset-0" focusGroup accessibility={{ role: "group", label: t("keyboards-keyboard") }}>
            {shown().map(key)}
          </view>
        )
      }
      {controls}
    </view>
  );
}
