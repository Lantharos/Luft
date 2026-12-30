import { createEffect, createMemo, createSignal, type Child } from "@lantharos/adler";
import { pageEntrance, type Transition } from "../theme/motion.ts";

const REVEAL = 24;

export function Scroll(props: {
  children: Child;
  fill?: boolean;
  onOffset?: (offset: number) => void;
  reveal?: () => [top: number, height: number] | undefined;
  transition?: Transition;
}) {
  const [visible, setVisible] = createSignal(0);
  const [height, setHeight] = createSignal(0);
  const [offset, setOffset] = createSignal(0);
  const { onOffset, transition, reveal } = props;
  const entrance = pageEntrance(transition);
  if (reveal)
    createEffect(() => {
      const item = reveal();
      const viewport = visible();
      if (!item || !viewport) return;
      const [top, size] = item;
      setOffset((value) => Math.min(top, Math.max(value, top + size - viewport)));
    });
  if (onOffset) createEffect(() => onOffset(offset()));
  const end = createMemo(() => Math.max(0, height() - visible()));
  createEffect(() => setOffset((value) => Math.min(value, end())));
  return (
    <view
      class="flex-col grow min-h-0 overflow-hidden"
      onLayout={(_, h) => setVisible(h)}
      smoothScroll
      onReveal={(top, bottom) => {
        const past = bottom + REVEAL - visible();
        if (top < REVEAL) setOffset((value) => Math.max(0, value + top - REVEAL));
        else if (past > 0) setOffset((value) => Math.min(end(), value + past));
      }}
      onScroll={(dy) => setOffset((value) => Math.min(end(), Math.max(0, value + dy)))}
      style={() => ({ ...entrance, scrollFade: [Math.min(18, offset()), Math.min(18, end() - offset())] })}
    >
      <view
        class="flex-col shrink-0"
        style={() => ({
          minHeight: props.fill ? visible() : undefined,
          y: -offset(),
          settle: "follow",
        })}
        onLayout={(_, h) => setHeight(h)}
      >
        {props.children}
      </view>
    </view>
  );
}
