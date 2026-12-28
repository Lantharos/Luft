import {
  createEffect,
  createMemo,
  createSignal,
  feed,
  quit,
  setHighContrast,
  setScheme,
  setTextScale,
  windowAction,
  type Child,
} from "@lantharos/adler";
import { Icon } from "./controls.tsx";
import { t } from "./locale.ts";
import { focusSearch } from "./focus.ts";

export function Scroll(props: { children: Child }) {
  const [visible, setVisible] = createSignal(0);
  const [height, setHeight] = createSignal(0);
  const [offset, setOffset] = createSignal(0);
  const end = createMemo(() => Math.max(0, height() - visible()));
  createEffect(() => setOffset((value) => Math.min(value, end())));
  return (
    <view
      class="flex-col grow min-h-0 overflow-hidden"
      onLayout={(_, h) => setVisible(h)}
      onScroll={(dy) => setOffset((value) => Math.min(end(), Math.max(0, value + dy)))}
      style={() => ({ scrollFade: [Math.min(18, offset()), Math.min(18, end() - offset())] })}
    >
      <view class="flex-col shrink-0" style={() => ({ y: -offset() })} onLayout={(_, h) => setHeight(h)}>
        {props.children}
      </view>
    </view>
  );
}

function WindowControls() {
  const actions = [
    ["minimize", () => windowAction("minimize")],
    ["maximize", () => windowAction("toggle-maximize")],
    ["close", quit],
  ] as const;
  return (
    <view class="items-center shrink-0 gap-2 ml-2">
      {actions.map(([action, run]) => (
        <view
          class="items-center justify-center w-[24px] h-[24px] rounded-full bg-hover hover:bg-selected"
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
  sidebar: Child;
  title: Child;
  leading?: Child;
  actions?: Child;
  children: Child;
}

export function Shell(props: ShellProps) {
  const dark = feed<boolean>("porcelain.dark");
  const scale = feed<number>("porcelain.scale");
  const contrast = feed<boolean>("porcelain.contrast");
  createEffect(() => setScheme(dark() ? "dark" : "light"));
  createEffect(() => setHighContrast(contrast() ?? false));
  createEffect(() => setTextScale(scale() ?? 1));
  return (
    <view class="w-full h-full glass bg-glass text-text text-[15px] font-medium rounded-[19px] overflow-hidden">
      <view class="w-[232px] shrink-0 flex-col p-3 gap-[2px]">{props.sidebar}</view>
      <view
        class="grow min-w-0 flex-col my-2 mr-2 rounded-xl bg-surface overflow-hidden"
        onClick={() => focusSearch(false)}
        style={{ boxShadow: { y: 2, blur: 13, color: "#00000018" } }}
      >
        <view class="h-[71px] shrink-0 items-center gap-2 pl-[23px] pr-[18px]" onDrag={{ start: () => windowAction("move") }}>
          {props.leading}
          <view class="grow min-w-0 items-center text-[25px] font-semibold truncate" accessibility={{ role: "heading" }}>
            {props.title}
          </view>
          {props.actions}
          <WindowControls />
        </view>
        {props.children}
      </view>
    </view>
  );
}
