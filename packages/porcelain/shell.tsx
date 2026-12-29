import {
  createEffect,
  createMemo,
  createSignal,
  feed,
  motion,
  requestClose,
  onKey,
  setHighContrast,
  setScheme,
  setTextScale,
  windowAction,
  type Child,
} from "@lantharos/adler";
import { enter } from "./motion.ts";
import { Icon, IconButton } from "./controls.tsx";
import { t } from "./locale.ts";
import { colors } from "./colors.ts";
import { focusSearch, sidebarOpen, showSidebar, searchFocused, dialogOpen } from "./input/focus.ts";

export function Scroll(props: {
  children: Child;
  onOffset?: (offset: number) => void;
  transition?: "back" | "forward" | "section";
}) {
  const [visible, setVisible] = createSignal(0);
  const [height, setHeight] = createSignal(0);
  const [offset, setOffset] = createSignal(0);
  const { onOffset, transition } = props;
  const entrance = transition === "section" ? enter(0, 9) : transition ? enter(transition === "back" ? -26 : 26) : {};
  if (onOffset) createEffect(() => onOffset(offset()));
  const end = createMemo(() => Math.max(0, height() - visible()));
  createEffect(() => setOffset((value) => Math.min(value, end())));
  return (
    <view
      class="flex-col grow min-h-0 overflow-hidden"
      onLayout={(_, h) => setVisible(h)}
      onScroll={(dy) => setOffset((value) => Math.min(end(), Math.max(0, value + dy)))}
      style={() => ({ ...entrance, scrollFade: [Math.min(18, offset()), Math.min(18, end() - offset())] })}
    >
      <view
        class="flex-col shrink-0"
        style={() => ({ y: -offset(), settleDuration: motion() === "full" ? 135 : 0 })}
        onLayout={(_, h) => setHeight(h)}
      >
        {props.children}
      </view>
    </view>
  );
}

function WindowControls({ closeOnly }: { closeOnly?: boolean }) {
  const close = ["close", requestClose] as const;
  const actions = closeOnly
    ? [close]
    : ([["minimize", () => windowAction("minimize")], ["maximize", () => windowAction("toggle-maximize")], close] as const);
  return (
    <view class="items-center shrink-0 gap-2 ml-2">
      {actions.map(([action, run]) => (
        <view
          class="items-center justify-center w-[24px] h-[24px] rounded-full bg-hover hover:bg-selected"
          style={() => ({ pressed: { scale: motion() === "full" ? 0.9 : 1, background: colors.selected } })}
          accessibility={{ role: "button", label: t("ui-window-" + action) }}
          onClick={run}
        >
          <Icon name={"window-" + action} size={16} />
        </view>
      ))}
    </view>
  );
}

interface ShellProps {
  sidebar?: Child;
  sidebarWidth?: number;
  title?: Child;
  leading?: Child;
  actions?: Child;
  overlay?: Child;
  locationBar?: boolean;
  children: Child;
}

export function Shell(props: ShellProps) {
  const [width, resize] = createSignal(1036);
  const hasSidebar = props.sidebar !== undefined;
  const sidebarWidth = props.sidebarWidth ?? 232;
  const narrow = createMemo(() => width() < (props.locationBar ? 950 : 593 + sidebarWidth));
  const wrap = createMemo(() => !!props.locationBar && width() < 700);
  const secondRow = createMemo(() => wrap() && width() < 560);
  const thirdRow = createMemo(() => secondRow() && width() < 425);
  createEffect(() => {
    if (!narrow()) showSidebar(false);
    else if (searchFocused()) showSidebar(true);
  });
  onKey((key) => {
    if (!narrow() || dialogOpen()) return;
    if (key.key === "Escape" && sidebarOpen()) {
      focusSearch(false);
      showSidebar(false);
    }
  });
  const dark = feed<boolean>("porcelain.dark");
  const scale = feed<number>("porcelain.scale");
  const contrast = feed<boolean>("porcelain.contrast");
  createEffect(() => setScheme(dark() ? "dark" : "light"));
  createEffect(() => setHighContrast(contrast() ?? false));
  createEffect(() => setTextScale(scale() ?? 1));
  return (
    <view
      onLayout={(w) => resize(w)}
      class="w-full h-full glass text-[15px] font-medium rounded-[15px] overflow-hidden"
      style={{ background: colors.glass, color: colors.text }}
    >
      <view class="shrink-0" style={() => ({ width: !hasSidebar || narrow() ? 8 : sidebarWidth })} />
      <view
        class="grow min-w-0 flex-col my-2 mr-2 rounded-[9px] overflow-hidden"
        onClick={() => focusSearch(false)}
        style={{ background: colors.surface, boxShadow: { y: 2, blur: 13, color: "#00000018" } }}
      >
        {props.title !== undefined && (
          <view
            class="shrink-0 items-center gap-[12px] pl-[19px] pr-[17px]"
            style={() => ({
              height: thirdRow() ? 161 : wrap() ? 115 : 68,
              padding: [0, 17, thirdRow() ? 90 : wrap() ? 44 : 0, 19],
            })}
          >
            <view class="absolute inset-0" onDrag={{ start: () => windowAction("move") }} />
            {() =>
              hasSidebar &&
              narrow() && <IconButton icon="sidebar-show" label={t("ui-window-sidebar")} onClick={() => showSidebar(true)} />
            }
            {props.leading}
            {() => wrap() && <view class="grow" />}
            <view
              class="grow min-w-0 items-center text-[25px] font-semibold truncate"
              style={() =>
                wrap() ? { position: "absolute", inset: [63, secondRow() && !thirdRow() ? 247 : 17, null, 19] } : {}
              }
              accessibility={{ role: "heading" }}
            >
              {props.title}
            </view>
            {props.actions && (
              <view
                class="shrink-0 items-center"
                style={() => (secondRow() ? { position: "absolute", inset: [thirdRow() ? 110 : 63, 17, null, null] } : {})}
              >
                {props.actions}
              </view>
            )}
            <WindowControls />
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
        sidebarOpen() && (
          <view
            class="absolute inset-0 bg-black/30"
            style={enter()}
            onClick={() => {
              showSidebar(false);
              focusSearch(false);
            }}
          />
        )
      }
      {hasSidebar && (
        <view
          class="absolute h-full flex-col p-2 gap-[2px]"
          style={() => ({
            inset: [0, null, 0, 0],
            width: sidebarWidth,
            ...(narrow() && sidebarOpen() ? enter(-24, 0, 1, 220) : {}),
            display: !narrow() || sidebarOpen() ? "flex" : "none",
            background: narrow() ? colors.surface : undefined,
          })}
        >
          {props.sidebar}
        </view>
      )}
      {props.overlay}
    </view>
  );
}
