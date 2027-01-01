import {
  createEffect,
  createMemo,
  createSignal,
  motion,
  requestClose,
  onKey,
  windowAction,
  type Child,
} from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { ToolbarButton } from "../controls/iconButton.tsx";
import { focused, focusSearch, searchFocused, showSidebar, sidebarOpen } from "../input/focus.ts";
import { Search, type SearchProps } from "../input/search.tsx";
import { Dialogs } from "../overlay/dialogs.tsx";
import { dialogOpen } from "../overlay/stack.ts";
import { copySelection } from "../text/selectable.tsx";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { enter, presence, press } from "../theme/motion.ts";
import { WindowDragRegion } from "./navigation.tsx";
import { Scroll } from "../scroll/scroll.tsx";

export function WindowControls({ closeOnly }: { closeOnly?: boolean }) {
  const close = ["close", requestClose] as const;
  const actions = closeOnly
    ? [close]
    : ([
        ["minimize", () => windowAction("minimize")],
        ["maximize", () => windowAction("toggle-maximize")],
        close,
      ] as const);
  return (
    <view class="items-center shrink-0">
      {actions.map(([action, run]) => (
        <view
          class="group items-center justify-center size-7"
          style={() => ({ pressed: press(0.9) })}
          focusable={false}
          accessibility={{ role: "button", label: t("ui-window-" + action) }}
          onClick={run}
        >
          <view
            class="size-5 items-center justify-center rounded-full"
            style={{
              background: { light: "#0000001c", dark: "#ffffff1c" },
              groupHover: { background: action === "close" ? "#fa726b" : { light: "#00000030", dark: "#ffffff30" } },
            }}
          >
            <Icon
              name={"window-" + action}
              size={16}
              color={{ light: "#424242", dark: "#bdbdbd" }}
              groupHoverColor={action === "close" ? "#221716" : colors.text}
            />
          </view>
        </view>
      ))}
    </view>
  );
}

export function Sidebar({ children, footer, ...search }: SearchProps & { children: Child; footer?: Child }) {
  return (
    <>
      <Search {...search} />
      <Scroll fill aside>
        <WindowDragRegion />
        <view class="flex-col grow shrink-0" focusGroup>
          {children}
        </view>
      </Scroll>
      {footer}
    </>
  );
}

export function PageBody({ children }: { children: Child }) {
  return <view class="flex-col grow px-5 pt-1.5 pb-6">{children}</view>;
}

export function PageTitle({ text }: { text: () => string | null }) {
  return () => {
    const title = text();
    return (
      <view class="min-w-0 truncate" style={enter(0, 4, 1, 170)}>
        {title}
      </view>
    );
  };
}

const sidebarWidth = 270;
export const frameRadius = 15;
export const panelInset = 8;

interface ShellProps {
  sidebar?: Child;
  title?: Child;
  leading?: Child;
  actions?: Child;
  overlay?: Child;
  locationBar?: symbol;
  closeOnly?: boolean;
  children: Child;
}

export function Shell(props: ShellProps) {
  const [width, resize] = createSignal(1036);
  const hasSidebar = props.sidebar !== undefined;
  const [actionsWidth, measureActions] = createSignal(0);
  const narrow = createMemo(() => width() < sidebarWidth + (props.locationBar ? 700 : 593));
  const duration = 145;
  const drawer = presence(() => (hasSidebar && narrow() && sidebarOpen() ? true : null), duration);
  const editing = createMemo(() => !!props.locationBar && focused() === props.locationBar);
  const roomBesideActions = createMemo(() => width() - actionsWidth());
  const wrap = createMemo(() => !!props.locationBar && roomBesideActions() < 505);
  const secondRow = createMemo(() => wrap() && roomBesideActions() < 330);
  const thirdRow = createMemo(() => secondRow() && roomBesideActions() < 210);
  const hideNavigation = createMemo(() => editing() && !wrap());
  const sharesPathRow = createMemo(() => secondRow() && !thirdRow());
  createEffect(() => {
    if (!narrow()) showSidebar(false);
    else if (searchFocused()) showSidebar(true);
  });
  copySelection();
  onKey((key) => {
    if (!narrow() || dialogOpen()) return;
    if (key.key === "Escape" && sidebarOpen()) {
      focusSearch(false);
      showSidebar(false);
    }
  });
  return (
    <view
      onLayout={(w) => resize(w)}
      class="w-full h-full glass text-label font-medium overflow-hidden"
      style={{ radius: frameRadius, background: colors.glass, color: colors.text }}
    >
      <view class="shrink-0" style={() => ({ width: !hasSidebar || narrow() ? panelInset : sidebarWidth })} />
      <view
        class="grow min-w-0 flex-col overflow-hidden"
        onClick={() => focusSearch(false)}
        style={{
          margin: [panelInset, panelInset, panelInset, 0],
          radius: frameRadius,
          background: colors.surface,
          boxShadow: { y: 2, blur: 13, color: "#00000018" },
        }}
      >
        {props.title !== undefined && (
          <view
            class="shrink-0 items-center gap-3"
            style={() => ({
              height: thirdRow() ? 161 : wrap() ? 115 : 68,
              padding: [0, 16, thirdRow() ? 90 : wrap() ? 44 : 0, 20],
            })}
          >
            <WindowDragRegion />
            {() =>
              hasSidebar &&
              narrow() &&
              !hideNavigation() && (
                <ToolbarButton icon="sidebar-show" label={t("ui-window-sidebar")} onClick={() => showSidebar(true)} />
              )
            }
            {props.locationBar ? (
              <view class="items-center shrink-0" style={() => ({ display: hideNavigation() ? "none" : "flex" })}>
                {props.leading}
              </view>
            ) : (
              props.leading
            )}
            {() => wrap() && <view class="grow" />}
            <view
              class="grow min-w-0 items-center text-page font-semibold truncate"
              style={() =>
                wrap()
                  ? {
                      position: "absolute",
                      inset: [63, sharesPathRow() && !editing() ? actionsWidth() + 28 : 16, null, 20],
                    }
                  : {}
              }
              accessibility={{ role: "heading" }}
            >
              {props.title}
            </view>
            {props.actions && (
              <view
                class="shrink-0 items-center gap-1"
                onLayout={props.locationBar ? (w) => measureActions(w) : undefined}
                style={() =>
                  hideNavigation() || (editing() && sharesPathRow())
                    ? { display: "none" }
                    : secondRow()
                      ? { position: "absolute", inset: [thirdRow() ? 110 : 63, 16, null, null] }
                      : { margin: [0, -8, 0, 0] }
                }
              >
                {props.actions}
              </view>
            )}
            <WindowControls closeOnly={props.closeOnly} />
          </view>
        )}
        {props.children}
        {props.title === undefined && (
          <view class="absolute top-3 right-4">
            <WindowControls closeOnly />
          </view>
        )}
      </view>
      {() =>
        hasSidebar &&
        narrow() &&
        drawer.shown() && (
          <view
            class="absolute inset-0 bg-black/30"
            style={() => ({ ...enter(), opacity: drawer.leaving() ? 0 : 1, settleDuration: duration })}
            onClick={() => {
              showSidebar(false);
              focusSearch(false);
            }}
          />
        )
      }
      {hasSidebar && (
        <view
          class="absolute h-full flex-col p-2 gap-[2px] overflow-hidden"
          style={() => ({
            inset: [0, null, 0, 0],
            width: sidebarWidth,
            ...(narrow() && sidebarOpen() ? { ...enter(-52, 0, 1, 280), transitionKey: 1 } : {}),
            ...(narrow() && drawer.leaving()
              ? { x: motion() === "full" ? -52 : 0, opacity: 0, settleDuration: duration }
              : {}),
            display: !narrow() || drawer.shown() ? "flex" : "none",
            background: narrow() ? colors.surface : undefined,
          })}
        >
          <WindowDragRegion />
          {props.sidebar}
        </view>
      )}
      {props.overlay}
      <Dialogs />
    </view>
  );
}
