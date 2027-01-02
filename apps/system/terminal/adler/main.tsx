import {
  copyText,
  createEffect,
  createMemo,
  createSignal,
  feed,
  onCloseRequest,
  onKey,
  pasteText,
  post,
  setScheme,
  untrack,
} from "@lantharos/adler";
import {
  colors,
  dialogOpen,
  Dialogs,
  duration,
  frameRadius,
  IconButton,
  panelInset,
  showMessage,
  t,
  textFocused,
  WindowControls,
  WindowDragRegion,
} from "@lantharos/kontur";
import { followModifiers } from "./pane/input.ts";
import { Panes } from "./pane/panes.tsx";
import { openPreferences } from "./preferences/index.tsx";
import { settings, shades } from "./preferences/settings.ts";
import { TabList, Tabs } from "./tabs.tsx";
import { closeWindow } from "./workspace/actions.tsx";
import { shortcut } from "./workspace/shortcuts.ts";
import { begin, current, find, ready } from "./workspace/workspace.ts";

/** The narrowest window with room for tabs on the side. */
const ROOMY = 640;

interface Finished {
  id: number;
  text: string;
  took: number;
  failed: boolean;
}

/** Runs once for every thing that happens on a topic. */
function onTold<T>(topic: string, run: (told: T) => void) {
  const told = feed<T>(topic);
  createEffect(() => {
    const now = told();
    if (now !== undefined) untrack(() => run(now));
  });
}

function follow() {
  const desktop = feed<boolean>("kontur.dark");
  createEffect(() => {
    desktop();
    setScheme(shades().dark ? "dark" : "light");
  });
  onTold<{ text: string }>("terminal.copied", ({ text }) => copyText(text));
  onTold<{ id: number }>("terminal.clipboard-asked", ({ id }) =>
    pasteText((text) => post("terminal.clipboard", { id, text })),
  );
  onTold<{ reason: string }>("terminal.link-refused", ({ reason }) => showMessage(reason, ""));
  onTold<Finished>("terminal.finished", ({ id, text, took, failed }) =>
    post("terminal.notify", {
      id,
      title: text.split("\n", 1)[0] || t("terminal-desktop-app-name"),
      body: t(failed ? "terminal-failed" : "terminal-finished", { duration: duration(took) }),
    }),
  );
  followModifiers();
  onCloseRequest(closeWindow);
  onKey((key) => !dialogOpen() && !textFocused() && shortcut(key));
}

function Window() {
  const [width, resize] = createSignal(ROOMY);
  const aside = createMemo(() => settings().tabs === "side" && width() >= ROOMY);
  follow();
  begin();
  return (
    <view class="size-full" onLayout={(width) => resize(width)}>
      {() => aside() && <TabList />}
      <view class="grow min-w-0 flex-col">
        <view class="shrink-0 items-center h-12 pl-2 pr-3 gap-1">
          <WindowDragRegion />
          {() => (aside() ? <view class="grow" /> : <Tabs />)}
          <IconButton
            icon="search"
            size={16}
            keepFocus
            label={t("terminal-search-find")}
            onClick={() => find(current()!.pane())}
          />
          <IconButton icon="settings" size={16} label={t("terminal-preferences")} onClick={openPreferences} />
          <WindowControls />
        </view>
        <view
          class="grow min-w-0 min-h-0"
          style={() => ({ padding: [0, panelInset, panelInset, aside() ? 0 : panelInset] })}
        >
          <Panes />
        </view>
      </view>
      <Dialogs />
    </view>
  );
}

export function Main() {
  return (
    <view
      class="size-full glass text-label font-medium overflow-hidden"
      style={{ radius: frameRadius, background: colors.glass, color: colors.text }}
    >
      {() => ready() && <Window />}
    </view>
  );
}
