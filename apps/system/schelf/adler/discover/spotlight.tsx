import {
  after,
  createEffect,
  createMemo,
  createSignal,
  every,
  For,
  motion,
  onCleanup,
  untrack,
  type Accessor,
} from "@lantharos/adler";
import { displaysOn, post } from "@lantharos/adler/shell";
import type { Item } from "../catalog.ts";
import { cover, picture } from "../store/media/pictures.ts";
import { HEIGHT, Slide } from "./slide.tsx";

/** How long each one stays in milliseconds, and how long the next takes to cover it. */
const STAY = 7000;
const STAY_WITH_VIDEO = 10_000;
const FADE = 450;
/** How often the time that’s passed is drawn. The dot grows by less than half a pixel each time. */
const TICK = 100;
const DOT = 6;
const PILL = 26;

interface SpotlightProps {
  items: Accessor<Item[]>;
  selected: Accessor<number>;
  select: (index: number) => void;
  show: (item: Item) => void;
}

/** What the store features, one after another. */
export function Spotlight({ items, selected, select, show }: SpotlightProps) {
  const [width, resize] = createSignal(0);
  const [visible, see] = createSignal(false);
  const [hovered, hover] = createSignal(false);
  const at = () => Math.min(selected(), items().length - 1);
  const id = createMemo(() => items()[at()]?.id);
  const featured = createMemo(() => items().length > 0);
  const lively = createMemo(() => visible() && displaysOn() && motion() === "full");
  const video = createMemo(() => items()[at()]?.video);
  const advances = createMemo(() => motion() === "full" && items().length > 1);
  const stay = () => (video() ? STAY_WITH_VIDEO : STAY);
  const [passed, pass] = createSignal(0);
  /** The one on show, on top of the one it’s covering. */
  const [slides, stack] = createSignal<Item[]>([]);

  createEffect(() => items().forEach((item) => picture(cover(item)!)));
  createEffect(() => {
    if (!id()) return stack([]);
    const now = untrack(() => items()[at()]!);
    stack([
      ...untrack(slides)
        .filter(({ id }) => id !== now.id)
        .slice(-1),
      now,
    ]);
    onCleanup(after(FADE, () => stack([now])));
  });
  createEffect(() => {
    const url = lively() && video();
    if (!url) return;
    post("schelf.clip", url);
    onCleanup(() => post("schelf.clip", null));
  });
  createEffect(() => {
    id();
    pass(0);
  });
  createEffect(() => {
    if (!advances() || !lively() || hovered()) return;
    onCleanup(every(TICK, () => pass(passed() + TICK)));
  });
  createEffect(() => {
    if (passed() >= stay()) untrack(() => select((at() + 1) % items().length));
  });

  return () =>
    featured() && (
      <view
        class="rounded-group overflow-hidden"
        style={{ height: HEIGHT }}
        onLayout={resize}
        onVisibility={see}
        onHover={hover}
      >
        <For each={slides} by={({ id }) => id}>
          {(item) => (
            <Slide
              item={untrack(item)}
              fade={untrack(slides).length > 1 ? FADE : undefined}
              width={width}
              show={show}
            />
          )}
        </For>
        <view class="absolute bottom-3 left-[23px]">
          {() =>
            items().map(({ name }, index) => (
              <view
                class="h-6 items-center justify-center"
                style={() => ({ width: (index === at() ? PILL : DOT) + 18 })}
                accessibility={{ role: "button", label: name }}
                onClick={() => select(index)}
              >
                <view
                  class="h-[6px] rounded-full bg-[#ffffff70]"
                  style={() => ({ width: index === at() ? PILL : DOT })}
                >
                  {() =>
                    index === at() && (
                      <view
                        class="absolute left-0 h-full rounded-full bg-white"
                        style={() => ({
                          width: DOT + (PILL - DOT) * (advances() ? Math.min(1, passed() / stay()) : 1),
                        })}
                      />
                    )
                  }
                </view>
              </view>
            ))
          }
        </view>
      </view>
    );
}
