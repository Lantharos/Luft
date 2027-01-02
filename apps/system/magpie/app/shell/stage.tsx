import { createMemo, createSignal, onCleanup, windowFullscreen, type Child } from "@lantharos/adler";
import { colors, createTooltip, frameRadius, Icon, panelInset, press, t } from "@lantharos/kontur";
import { controls, stir } from "./fullscreen.ts";
import { hasNext, hasPrevious, step } from "./viewer.ts";

/** How near an edge the pointer has to be for the button there. */
const NEAR = 110;

/** The space for what's open. The whole window is its frame, and the whole screen when it fills that. */
export const stageMargin = (docked: boolean): [number, number, number, number] =>
  windowFullscreen() ? [0, 0, 0, 0] : [0, panelInset, docked ? 0 : panelInset, panelInset];
export const stageRadius = () => (windowFullscreen() ? 0 : frameRadius);
export const stageShadow = { y: 3, blur: 18, color: "#00000030" };

function Neighbour({ by, near }: { by: 1 | -1; near: () => boolean }) {
  const label = t(by > 0 ? "magpie-next" : "magpie-previous");
  const { hover, tooltip } = createTooltip(label);
  const shown = createMemo(() => near() && controls() && (by > 0 ? hasNext() : hasPrevious()));
  return () =>
    shown() && (
      <view
        class="absolute items-center justify-center"
        style={{ inset: by > 0 ? [0, 14, 0, null] : [0, null, 0, 14] }}
      >
        <view
          class="size-11 items-center justify-center rounded-full"
          style={() => ({
            background: colors.popup,
            boxShadow: { y: 3, blur: 14, color: "#00000040" },
            starting: { opacity: 0 },
            settle: "smooth",
            settleDuration: 140,
            pressed: press(0.92),
          })}
          focusable={false}
          accessibility={{ role: "button", label }}
          onHover={hover}
          onClick={() => step(by)}
        >
          <Icon name={by > 0 ? "chevron-right" : "chevron-left"} size={20} />
          {tooltip}
        </view>
      </view>
    );
}

interface Pointed {
  /** Where the pointer is, and how far that is from the right and the bottom. */
  x: number;
  y: number;
  right: number;
  bottom: number;
}

const [pointed, point] = createSignal<Pointed | null>(null);
/** Where the pointer is over what's open. */
export { pointed };

interface StageProps {
  docked?: () => boolean;
  /** Reaches the edges of the window, and leaves them without buttons. */
  flush?: boolean;
  children: Child;
}

/** What's open, with the way to the files beside it at the edges. */
export function Stage({ children, docked = () => false, flush }: StageProps) {
  let [width, height] = [0, 0];
  onCleanup(() => point(null));
  return (
    <view
      class="grow min-w-0 min-h-0"
      style={() => ({ margin: flush ? [0, 0, 0, 0] : stageMargin(docked()) })}
      onLayout={(...size) => ([width, height] = size)}
      onMove={(x, y) => {
        point({ x, y, right: width - x, bottom: height - y });
        stir();
      }}
      onHover={(over) => over || point(null)}
    >
      {children}
      {!flush && (
        <>
          <Neighbour by={-1} near={() => (pointed()?.x ?? NEAR) < NEAR} />
          <Neighbour by={1} near={() => (pointed()?.right ?? NEAR) < NEAR} />
        </>
      )}
    </view>
  );
}
