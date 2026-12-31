import { createEffect, createSignal, untrack, type Child } from "@lantharos/adler";
import { pageEntrance, type Transition } from "../theme/motion.ts";
import { takePageKeys } from "./pages.ts";
import { Scrollbar } from "./scrollbar.tsx";
import { createScroller } from "./scroller.ts";

export function Scroll(props: {
  children: Child;
  /** Makes short content as tall as the view, so it can be centered. */
  fill?: boolean;
  /** Is only as tall as its content while there’s room, as in a dialog. */
  fit?: boolean;
  /** Leaves Page Up, Page Down, Home and End to the page beside it. */
  aside?: boolean;
  onOffset?: (offset: number) => void;
  /** Starts this far down, for a page someone comes back to. */
  start?: number;
  reveal?: () => [top: number, height: number] | undefined;
  transition?: Transition;
}) {
  const [height, setHeight] = createSignal(0);
  const [near, approach] = createSignal(false);
  const { onOffset, transition, reveal } = props;
  const entrance = pageEntrance(transition);
  const scroller = createScroller(height);
  const { offset, visible } = scroller;
  if (!props.aside) takePageKeys(scroller.key);
  if (reveal)
    createEffect(() => {
      const item = reveal();
      if (item) scroller.reveal(item[0], item[0] + item[1]);
    });
  let start = props.start ?? 0;
  createEffect(() => {
    if (!start || scroller.end() < start) return;
    const back = start;
    start = 0;
    untrack(() => scroller.to(back));
  });
  if (onOffset) createEffect(() => onOffset(offset()));
  return (
    <view
      class="flex-col min-h-0"
      style={{ ...entrance, grow: props.fit ? 0 : 1 }}
      onHover={approach}
      smoothScroll
      onScroll={(delta) => {
        start = 0;
        scroller.by(delta);
      }}
      {...scroller.port}
    >
      <view
        class="flex-col min-h-0 overflow-hidden"
        style={() => ({ grow: props.fit ? 0 : 1, scrollFade: scroller.fade() })}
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
      <Scrollbar scroller={scroller} near={near} />
    </view>
  );
}
