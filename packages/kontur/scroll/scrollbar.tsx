import { after, createEffect, createMemo, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import type { Scroller } from "./scroller.ts";

const SHORTEST = 36;
const INSET = 4;
const LINGER = 900;

/** Shows while its view scrolls or the pointer is over it. Dragging it scrolls, and pressing beside it moves a page. */
export function Scrollbar({ scroller, near }: { scroller: Scroller; near: Accessor<boolean> }) {
  const { offset, end, visible, content, to, by } = scroller;
  const [moving, move] = createSignal(false);
  const [held, hold] = createSignal(false);
  const [over, hover] = createSignal(false);
  const track = createMemo(() => Math.max(0, visible() - 2 * INSET));
  const length = createMemo(() =>
    Math.min(track(), Math.max(SHORTEST, (visible() / Math.max(1, content())) * track())),
  );
  const travel = () => track() - length();
  const top = () => (offset() / Math.max(1, end())) * travel();
  const shown = () => moving() || held() || over() || near();

  let rest: (() => void) | undefined;
  let last = untrack(offset);
  createEffect(() => {
    const now = offset();
    if (now === last) return;
    last = now;
    rest?.();
    untrack(() => move(true));
    rest = after(LINGER, () => move(false));
  });
  onCleanup(() => rest?.());

  let pressed = 0;
  let grabbed = 0;
  return () =>
    end() > 0 &&
    track() > SHORTEST && (
      <view
        class="absolute w-3.5"
        style={{ inset: [INSET, 0, INSET, null] }}
        onHover={hover}
        onMove={(_, y) => (pressed = y)}
        onClick={() => {
          if (pressed < top()) by(-visible() + 60);
          else if (pressed > top() + length()) by(visible() - 60);
        }}
        onDrag={{
          start: (_, y) => {
            pressed = y;
            if (y < top() || y > top() + length()) return;
            grabbed = offset();
            hold(true);
          },
          move: (_, dy) => {
            if (held()) to(grabbed + (dy / Math.max(1, travel())) * end());
          },
          end: () => hold(false),
        }}
      >
        <view
          class="absolute w-1.5 rounded-full"
          style={() => ({
            inset: [0, 4, null, null],
            height: length(),
            y: top(),
            settle: "follow",
            opacity: shown() ? 1 : 0,
            background: held() || over() ? colors.scrollbarHeld : colors.scrollbar,
          })}
        />
      </view>
    );
}
