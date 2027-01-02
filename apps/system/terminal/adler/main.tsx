import {
  copyText,
  createEffect,
  createMemo,
  createSignal,
  onCloseRequest,
  onKey,
  pasteText,
  render,
  scheme,
  setScheme,
} from "@lantharos/adler";
import {
  dialogOpen,
  duration,
  IconButton,
  panelInset,
  t,
  textFocused,
  WindowControls,
  WindowDragRegion,
  WindowFrame,
} from "@lantharos/kontur";
import {
	giveClipboard,
	onClipboardAsked,
	onCommandFinished,
	onCopied,
	onNotified,
	sendNotice,
	settings,
	shades,
} from "./commands.ts";
import { followModifiers } from "./pane/input.ts";
import { Panes } from "./pane/panes.tsx";
import { openPreferences } from "./preferences/index.tsx";
import { TabList, Tabs } from "./tabs.tsx";
import { closeWindow } from "./workspace/actions.tsx";
import { shortcut } from "./workspace/shortcuts.ts";
import { begin, current, find } from "./workspace/workspace.ts";

/** The narrowest window with room for tabs on the side. */
const ROOMY = 640;

/** Draws in the colors of the terminals, which can be set apart from the rest of the desktop. */
function followShades() {
  createEffect(() => {
    const own = shades().dark ? "dark" : "light";
    if (scheme() !== own) setScheme(own);
  });
}

function followTerminals() {
  const show = () => t("terminal-notice-show");
  onCopied(copyText);
  onClipboardAsked((id) => pasteText((text) => void giveClipboard(id, text)));
  onNotified(({ id, title, body }) => {
    void sendNotice({ id, app: t("terminal-desktop-app-name"), title, body, show: show() });
  });
  onCommandFinished(({ id, text, took, failed }) => {
    const app = t("terminal-desktop-app-name");
    const body = t(failed ? "terminal-failed" : "terminal-finished", { duration: duration(took) });
    void sendNotice({ id, app, title: text.split("\n", 1)[0] || app, body, show: show() });
  });
}

function Window() {
  const [width, resize] = createSignal(ROOMY);
  const aside = createMemo(() => settings().tabs === "side" && width() >= ROOMY);
  followModifiers();
  onCloseRequest(closeWindow);
  onKey((key) => !dialogOpen() && !textFocused() && shortcut(key));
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
    </view>
  );
}

followShades();
followTerminals();
begin();
render(() => (
  <WindowFrame>
    <Window />
  </WindowFrame>
));
