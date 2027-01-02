import { createMemo, createSignal, For } from "@lantharos/adler";
import { Icon } from "@lantharos/kontur";
import type { Item } from "../commands.ts";
import { thumbnail } from "../library/thumbnails.ts";
import { Dock, STRIP } from "../shell/dock.tsx";
import { position, select, siblings, step } from "../shell/viewer.ts";

const SLICE = 30;
const GAP = 4;
const PITCH = SLICE + GAP;
/** What's open stands out by showing its whole width, and a little room around it. */
const WIDEST = 92;
const ROOM = 9;
/** How far before an edge the slices start to fade. */
const EDGE = 130;
/** How far a touchpad scrolls for one photo. */
const STEP = 30;

function Slice({ item, active, wide }: { item: Item; active: () => boolean; wide: () => number }) {
  const look = thumbnail(item);
  return (
    <view class="size-full justify-center bg-raised">
      {() => {
        const src = look();
        return (
          src && (
            <image class="shrink-0 h-full" src={src} style={() => ({ width: active() ? wide() : WIDEST * 0.75 })} />
          )
        );
      }}
      {item.kind === "video" && (
        <view class="absolute size-full items-center justify-center" style={{ background: "#00000050" }}>
          <Icon name="play" size={14} color="#ffffff" />
        </view>
      )}
    </view>
  );
}

/** The files beside what's open, which stays in the middle. */
export function Strip({ shape }: { shape: () => number }) {
  const [room, resize] = createSignal(0);
  const wide = () => Math.min(WIDEST, Math.max(SLICE, STRIP * shape()));
  const shown = createMemo(() => {
    const around = Math.ceil(room() / 2 / PITCH) + 1;
    const first = Math.max(0, position() - around);
    return siblings()
      .slice(first, position() + around + 1)
      .map((item, index) => ({ item, index: first + index }));
  });
  const left = (index: number) => {
    const by = index - position();
    const middle = room() / 2;
    if (!by) return middle - wide() / 2;
    const edge = wide() / 2 + ROOM;
    return by < 0 ? middle - edge + by * PITCH + GAP : middle + edge + (by - 1) * PITCH;
  };
  let scrolled = 0;
  return (
    <Dock>
      <view
        class="grow overflow-hidden"
        style={{ height: STRIP }}
        focusGroup
        onLayout={(width) => resize(width)}
        onScroll={(delta, sideways, notches) => {
          if (notches) return void step(notches > 0 ? 1 : -1);
          scrolled += Math.abs(sideways) > Math.abs(delta) ? sideways : delta;
          for (; Math.abs(scrolled) >= STEP; scrolled -= Math.sign(scrolled) * STEP) step(scrolled > 0 ? 1 : -1);
        }}
      >
        <For each={shown} by={({ item }) => item.path}>
          {(entry) => {
            const { item } = entry();
            const active = () => entry().index === position();
            return (
              <view
                class="absolute overflow-hidden"
                style={() => {
                  const x = left(entry().index);
                  const width = active() ? wide() : SLICE;
                  const edge = Math.min(x + width / 2, room() - x - width / 2);
                  return {
                    inset: [0, null, null, 0],
                    width,
                    height: STRIP,
                    x,
                    radius: active() ? 9 : 7,
                    opacity: active() ? 1 : Math.max(0, Math.min(0.85, edge / EDGE)),
                    hover: { opacity: 1 },
                    settle: "smooth",
                  };
                }}
                accessibility={() => ({ role: "button", label: item.name, checked: active() })}
                onClick={() => select(entry().item)}
              >
                <Slice item={item} active={active} wide={wide} />
              </view>
            );
          }}
        </For>
      </view>
    </Dock>
  );
}
