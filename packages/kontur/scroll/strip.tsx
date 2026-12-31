import { batch, createEffect, createSignal, untrack, type Child } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { t } from "../theme/locale.ts";
import { enter, squeeze } from "../theme/motion.ts";
import { createScroller } from "./scroller.ts";

export interface StripItem {
  label: string;
  onClick: () => void;
  content: Child;
}

interface StripProps {
  items: StripItem[];
  gap?: number;
  /** How far it reaches past the content of the page on both sides. */
  bleed?: number;
}

/** Large pictures side by side. It moves sideways, and leaves scrolling down to the page. */
export function Strip({ items, gap = 12, bleed = 0 }: StripProps) {
  const [content, measure] = createSignal(0);
  const [near, approach] = createSignal(false);
  const [stepping, step] = createSignal(false);
  const scroller = createScroller(content);
  const { offset, end, visible, to } = scroller;
  const widths = items.map(() => createSignal(0));
  const start = (index: number) => widths.slice(0, index).reduce((sum, [width]) => sum + width() + gap, 0);

  function glide(left: number) {
    batch(() => {
      step(true);
      to(left);
    });
  }
  function turn(by: 1 | -1) {
    const room = visible() - 2 * bleed;
    const edge = offset() + by * room;
    const starts = items.map((_, index) => start(index));
    const next =
      by > 0
        ? starts.find((left, index) => left > offset() + 1 && left + widths[index]![0]() > offset() + room + 1)
        : starts.find((left) => left >= edge);
    glide(next ?? edge);
  }
  function show(index: number) {
    const left = start(index);
    const right = left + widths[index]![0]();
    const room = visible() - 2 * bleed;
    if (left < offset()) glide(left);
    else if (right > offset() + room) glide(Math.min(left, right - room));
  }
  createEffect(() => {
    if (!near()) untrack(() => step(false));
  });

  const arrow = (by: 1 | -1) => () =>
    near() &&
    (by > 0 ? offset() < end() - 1 : offset() > 1) && (
      <view
        class="absolute size-10 items-center justify-center rounded-full bg-popup"
        style={() => ({
          ...enter(0, 0, 0.9, 140),
          inset: by > 0 ? [null, bleed, null, null] : [null, null, null, bleed],
          boxShadow: { y: 3, blur: 12, color: "#00000040" },
          pressed: squeeze(),
        })}
        focusable={false}
        accessibility={{ role: "button", label: t(by > 0 ? "ui-strip-next" : "ui-strip-previous") }}
        onClick={() => turn(by)}
      >
        <Icon name={by > 0 ? "go-next" : "go-previous"} size={18} />
      </view>
    );

  return (
    <view class="items-center" style={{ margin: [0, -bleed, 0, -bleed] }} onHover={approach}>
      <view
        class="grow w-0 overflow-hidden"
        sideways
        smoothScroll
        onScroll={(_, sideways) =>
          batch(() => {
            step(false);
            scroller.by(sideways);
          })
        }
        onLayout={(width) => scroller.port.onLayout(width, width)}
      >
        <view
          class="shrink-0"
          focusGroup
          style={() => ({ gap, padding: [0, bleed, 0, bleed], x: -offset(), settle: stepping() ? "smooth" : "follow" })}
          onLayout={(width) => measure(width)}
        >
          {items.map(({ label, onClick, content }, index) => (
            <view
              class="shrink-0"
              accessibility={{ role: "button", label }}
              onLayout={(width) => widths[index]![1](width)}
              onFocus={(focused) => focused && show(index)}
              onClick={onClick}
            >
              {content}
            </view>
          ))}
        </view>
      </view>
      {arrow(-1)}
      {arrow(1)}
    </view>
  );
}
