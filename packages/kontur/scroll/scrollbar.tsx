import { after, createEffect, createMemo, createSignal, onCleanup, untrack, type Accessor } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import type { Scroller } from "./scroller.ts";

const SHORTEST = 36;
const INSET = 4;
const THICKNESS = 14;
const LINGER = 900;

interface ScrollbarProps {
  scroller: Scroller;
  near: Accessor<boolean>;
  /** Lies along the bottom, for a view that moves sideways. */
  sideways?: boolean;
}

/** Shows while its view scrolls or the pointer is over it. Dragging it scrolls, and pressing beside it moves a page. */
export function Scrollbar({ scroller, near, sideways }: ScrollbarProps) {
  const { offset, end, visible, content, to, by } = scroller;
  const [moving, move] = createSignal(false);
  const [held, hold] = createSignal(false);
  const [over, hover] = createSignal(false);
  const track = createMemo(() => Math.max(0, visible() - 2 * INSET));
  const length = createMemo(() =>
    Math.min(track(), Math.max(SHORTEST, (visible() / Math.max(1, content())) * track())),
  );
  const travel = () => track() - length();
  const along = (x: number, y: number) => (sideways ? x : y);
  const start = () => (offset() / Math.max(1, end())) * travel();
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
        class="absolute"
        style={
          sideways
            ? { inset: [null, INSET, 0, INSET], height: THICKNESS }
            : { inset: [INSET, 0, INSET, null], width: THICKNESS }
        }
        onHover={hover}
        onMove={(x, y) => (pressed = along(x, y))}
        onClick={() => {
          if (pressed < start()) by(-visible() + 60);
          else if (pressed > start() + length()) by(visible() - 60);
        }}
        onDrag={{
          start: (x, y) => {
            pressed = along(x, y);
            if (pressed < start() || pressed > start() + length()) return;
            grabbed = offset();
            hold(true);
          },
          move: (dx, dy) => {
            if (held()) to(grabbed + (along(dx, dy) / Math.max(1, travel())) * end());
          },
          end: () => hold(false),
        }}
      >
        <view
          class="absolute rounded-full"
          style={() => ({
            ...(sideways
              ? { inset: [null, null, 4, 0], width: length(), height: 6, x: start() }
              : { inset: [0, 4, null, null], width: 6, height: length(), y: start() }),
            settle: "follow",
            opacity: shown() ? 1 : 0,
            background: held() || over() ? colors.scrollbarHeld : colors.scrollbar,
          })}
        />
      </view>
    );
}
