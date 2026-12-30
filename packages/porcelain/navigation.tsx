import {
  createMemo,
  motion,
  onKey,
  untrack,
  windowAction,
  type Accessor,
  type Child,
  type PopupProps,
} from "@lantharos/adler";
import { colors } from "./colors.ts";
import { Icon, ToolbarButton } from "./controls.tsx";
import { dialogOpen, focusSearch, sidebarOpen, textFocused } from "./input/focus.ts";
import { enter, pageEntrance, presence, type Transition } from "./motion.ts";

export function WindowDragRegion() {
  return <view class="absolute inset-0" onDrag={{ start: () => windowAction("move") }} />;
}

export function HistoryButtons(props: {
  back: () => void;
  forward: () => void;
  backLabel: string;
  forwardLabel: string;
  canBack: () => boolean;
  canForward: () => boolean;
  blocked?: () => boolean;
  children?: Child;
}) {
  onKey((key) => {
    const back = key.key === "XF86Back" || (key.alt && key.key === "Left");
    const forward = key.key === "XF86Forward" || (key.alt && key.key === "Right");
    if ((!back && !forward) || dialogOpen() || sidebarOpen() || props.blocked?.()) return;
    if (key.alt && textFocused()) return;
    if (back ? !props.canBack() : !props.canForward()) return;
    focusSearch(false);
    if (back) props.back();
    else props.forward();
  });
  return (
    <view class="items-center gap-[7px] mr-2">
      <ToolbarButton
        icon="chevron-left"
        size={24}
        label={props.backLabel}
        disabled={() => !props.canBack()}
        onClick={props.back}
      />
      <ToolbarButton
        icon="chevron-right"
        size={24}
        label={props.forwardLabel}
        disabled={() => !props.canForward()}
        onClick={props.forward}
      />
      {props.children}
    </view>
  );
}

const arrows = { top: "go-up", bottom: "go-down", left: "go-previous", right: "go-next" };

export function MenuChevron(props: { side?: PopupProps["side"]; open: Accessor<boolean>; size?: number }) {
  return (
    <view
      class="shrink-0 items-center justify-center"
      style={() => ({
        rotate: props.open() ? 180 : 0,
        settle: "smooth",
        settleDuration: motion() === "full" ? 160 : 0,
      })}
    >
      <Icon name={arrows[props.side ?? "bottom"]} size={props.size ?? 13} color={colors.muted} />
    </view>
  );
}

type MenuProps = Pick<PopupProps, "side" | "align" | "gap" | "shift" | "grab" | "onClose" | "onKey" | "onHover"> & {
  width?: number;
  height?: number;
  children: Child;
};

export function MenuPopup({ width, height, children, ...placement }: MenuProps) {
  const fluid = motion() === "full";
  return (
    <popup {...placement} fluid={fluid || undefined}>
      <view
        class="flex-col p-1.5 rounded-[15px] bg-toolbar text-text"
        style={{ width, height, borderWidth: 1, borderColor: colors.line, ...(fluid ? {} : enter()) }}
      >
        {children}
      </view>
    </popup>
  );
}

export function PageTransition(props: {
  location: Accessor<string | undefined>;
  view: Accessor<string>;
  depth?: Accessor<number>;
  children: Child;
}) {
  const location = createMemo(props.location);
  const view = createMemo(props.view);
  let transitionKey = 0;
  let last: { location: string | undefined; depth: number } | undefined;
  const transition = createMemo(() => {
    const here = location();
    view();
    const depth = props.depth ? untrack(props.depth) : 0;
    let direction: Transition = "section";
    if (last?.location && last.location !== here && depth !== last.depth)
      direction = depth < last.depth ? "back" : "forward";
    last = { location: here, depth };
    return { direction, transitionKey: ++transitionKey };
  });
  return (
    <view
      class="grow w-0 min-h-0 overflow-hidden"
      style={() => ({ ...pageEntrance(transition().direction), transitionKey: transition().transitionKey })}
    >
      {props.children}
    </view>
  );
}

export function SidePanel(props: { open: Accessor<boolean>; overlay: Accessor<boolean>; children: Accessor<Child> }) {
  const duration = 145;
  const { shown, leaving } = presence(() => (props.open() ? props.children : null), duration);
  return () => {
    const content = shown();
    if (!content) return;
    const entrance = enter(36, 0, 1, 290);
    return (
      <view
        class="shrink-0"
        style={() => ({
          ...entrance,
          background: colors.surface,
          ...(leaving() ? { x: motion() === "full" ? 36 : 0, opacity: 0, settleDuration: duration } : {}),
          ...(props.overlay() || leaving() ? { position: "absolute", inset: [0, 0, 0, null] } : {}),
        })}
      >
        {content}
        {() => leaving() && <view class="absolute inset-0" onClick={() => {}} />}
      </view>
    );
  };
}
