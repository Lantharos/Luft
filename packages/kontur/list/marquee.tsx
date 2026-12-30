import { batch, createSignal, every, onCleanup, tone, type Accessor, type Drag } from "@lantharos/adler";
import type { Scroller } from "../scroll/scroller.ts";
import { colors } from "../theme/colors.ts";
import type { Geometry } from "./geometry.ts";

const SLACK = 10;

/** Selects by dragging a rectangle from an empty part of the list, scrolling when it goes past an edge. */
export function createMarquee(options: {
  scroller: Scroller;
  geometry: Geometry;
  margin: number;
  /** How much there is above the items. */
  above: Accessor<number>;
  /** Called as the drag begins, with what should stay selected. */
  begin: () => (indices: number[]) => void;
}) {
  const { scroller, geometry, margin, above, begin } = options;
  const [box, draw] = createSignal<{ left: number; top: number; width: number; height: number } | null>(null);
  let origin: { x: number; y: number; from: number } | undefined;
  let choose: ((indices: number[]) => void) | undefined;
  let point = { x: 0, y: 0 };
  let touched = "";
  let creep: (() => void) | undefined;

  function update() {
    if (!origin || !choose) return;
    const y = point.y + scroller.offset();
    const left = Math.min(origin.x, point.x);
    const top = Math.max(0, Math.min(origin.y, y));
    const right = Math.max(origin.x, point.x);
    const bottom = Math.max(origin.y, y);
    draw({ left, top, width: right - left, height: bottom - top });
    const indices = geometry.touching(left - margin, right - margin, top - above(), bottom - above());
    const key = indices.join();
    if (key !== touched) choose(indices);
    touched = key;
  }
  function past() {
    return Math.min(0, point.y) + Math.max(0, point.y - scroller.visible());
  }
  function finish() {
    creep?.();
    creep = origin = choose = undefined;
    touched = "";
    draw(null);
  }
  onCleanup(() => creep?.());

  const drag: Drag = {
    start(x, y) {
      origin = { x, y: y + scroller.offset(), from: y };
    },
    move(dx, dy) {
      if (!origin || (!choose && Math.hypot(dx, dy) < SLACK)) return;
      choose ??= begin();
      point = { x: origin.x + dx, y: origin.from + dy };
      batch(update);
      if (!past()) {
        creep?.();
        creep = undefined;
      } else
        creep ??= every(16, () =>
          batch(() => {
            scroller.by(past() / 6);
            update();
          }),
        );
    },
    end: finish,
    cancel: finish,
  };

  const overlay = () => {
    const area = box();
    return (
      area && (
        <view
          class="absolute rounded-small"
          style={{
            inset: [area.top - scroller.offset(), null, null, area.left],
            width: area.width,
            height: area.height,
            background: tone(colors.accent) + "28",
            borderColor: colors.accent,
            borderWidth: 1,
          }}
        />
      )
    );
  };
  return { drag, overlay, update };
}
