import { createSignal, windowFullscreen, type Child } from "@lantharos/adler";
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
  const shown = () => near() && controls() && (by > 0 ? hasNext() : hasPrevious());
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

/** What's open, with the way to the files beside it at the edges. */
export function Stage({ children, docked }: { children: Child; docked: () => boolean }) {
  const [width, resize] = createSignal(0);
  const [at, point] = createSignal<number | null>(null);
  return (
    <view
      class="grow min-w-0 min-h-0"
      style={() => ({ margin: stageMargin(docked()) })}
      onLayout={(width) => resize(width)}
      onMove={(x) => {
        point(x);
        stir();
      }}
      onHover={(over) => over || point(null)}
    >
      {children}
      <Neighbour by={-1} near={() => at() !== null && at()! < NEAR} />
      <Neighbour by={1} near={() => at() !== null && at()! > width() - NEAR} />
    </view>
  );
}
