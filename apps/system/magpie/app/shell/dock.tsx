import { batch, createSignal, windowFullscreen, type Child } from "@lantharos/adler";
import { colors, createTooltip, Icon, press, type IconName } from "@lantharos/kontur";
import { controls } from "./fullscreen.ts";

/** How tall what's in a dock is. */
export const STRIP = 46;
export const DOCK = STRIP + 20;
/** How far what floats over a full screen is from its edges. */
export const FLOATS = 12;

/** What moves through what's open, along the bottom: an action, the strip, and how it's shown. */
export function Dock({ start, children, end }: { start?: Child; children: Child; end?: Child }) {
  return (
    <view
      class="shrink-0 items-center gap-3 px-3"
      style={() => ({
        height: DOCK,
        ...(windowFullscreen()
          ? {
              position: "absolute",
              inset: [null, FLOATS, FLOATS, FLOATS],
              radius: 18,
              background: colors.popup,
              opacity: controls() ? 1 : 0,
              y: controls() ? 0 : 12,
              settle: "smooth",
            }
          : {}),
      })}
    >
      {start && <view class="shrink-0 items-center gap-1">{start}</view>}
      <view class="grow w-0 min-w-0 items-center" style={{ height: STRIP }}>
        {children}
      </view>
      {end && <view class="shrink-0 items-center gap-1">{end}</view>}
    </view>
  );
}

/** The one round button a dock starts with. */
export function Main({ icon, label, onClick }: { icon: () => IconName; label: () => string; onClick: () => void }) {
  const { hover, tooltip } = createTooltip(label);
  return (
    <view
      class="size-10 shrink-0 items-center justify-center rounded-full"
      style={() => ({ background: colors.text, pressed: press(0.92), hover: { opacity: 0.88 } })}
      accessibility={() => ({ role: "button", label: label() })}
      onHover={hover}
      onClick={() => {
        hover(false);
        onClick();
      }}
    >
      {() => <Icon name={icon()} size={18} color={{ light: "#ffffff", dark: "#161616" }} />}
      {tooltip}
    </view>
  );
}

/** Follows the pointer along a strip, from 0 to 1. Spread `port` on its view. */
export function createScrub(seek: (share: number) => void) {
  const [width, resize] = createSignal(0);
  const [over, point] = createSignal<number | null>(null);
  let at = 0;
  const share = (x: number) => Math.min(1, Math.max(0, x / Math.max(1, width())));
  const go = (x: number) =>
    batch(() => {
      point(share(x));
      seek(share(x));
    });
  return {
    width,
    /** Where the pointer is, or null while it's elsewhere. */
    over,
    port: {
      onLayout: (width: number) => resize(width),
      onMove: (x: number) => {
        at = x;
        point(share(x));
      },
      onHover: (hovered: boolean) => {
        if (!hovered) point(null);
      },
      onDrag: {
        start: (x: number) => go((at = x)),
        move: (dx: number) => go(at + dx),
      },
    },
  };
}
