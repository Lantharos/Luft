import { createSignal, onCloseRequest, onKey, render } from "@lantharos/adler";
import {
  dialogOpen,
  IconButton,
  Panel,
  panelInset,
  Segmented,
  t,
  WindowControls,
  WindowDragRegion,
  WindowFrame,
} from "@lantharos/kontur";
import { settings } from "./commands.ts";
import { Editor } from "./editor/editor.tsx";
import { find, search, searching } from "./editor/search.ts";
import { Folder } from "./folder/folder.tsx";
import { folder } from "./folder/tree.ts";
import { pathsOf } from "./names.ts";
import { shortcut } from "./palette/keys.ts";
import { openPreferences } from "./preferences/index.tsx";
import { Reader } from "./reader/reader.tsx";
import { change, filesShown, hasRoomForBoth, hasRoomForFiles, resize, view } from "./settings.ts";
import { Start } from "./start.tsx";
import { openAll, start } from "./workspace/opening.ts";
import { closeWindow } from "./workspace/saving.tsx";
import { Tabs } from "./workspace/strip.tsx";
import { current, opened, type Tab } from "./workspace/tabs.ts";

const VIEWS = { write: "pencil", both: "columns-2", read: "book-open" } as const;

/** The text of a document, the way it reads, or both. */
function Shown({ tab, margin }: { tab: Tab; margin: [number, number, number, number] }) {
  const [share, setShare] = createSignal(0);
  const [top, right, bottom] = margin;
  return () => {
    const shown = view();
    const both = shown === "both";
    return (
      <>
        {shown !== "read" && (
          <view class="grow w-0 min-w-0">
            <Panel margin={margin}>
              <Editor tab={tab} onShare={setShare} />
            </Panel>
          </view>
        )}
        {shown !== "write" && (
          <view class="grow w-0 min-w-0">
            <Panel margin={both ? [top, right, bottom, 0] : margin}>
              <Reader open={tab.open!} share={both ? share : undefined} />
            </Panel>
          </view>
        )}
      </>
    );
  };
}

function Pages() {
  return (
    <view
      class="grow min-w-0 min-h-0"
      onFiles={{ drop: (uris, _x, _y, _internal) => void openAll(pathsOf(uris)) }}
    >
      {() => {
        const tab = current();
        const margin: [number, number, number, number] = [0, panelInset, panelInset, filesShown() ? 0 : panelInset];
        if (tab?.open) return <Shown tab={tab} margin={margin} />;
        return (
          <Panel margin={margin}>
            <view style={{ height: 14 }} />
            {tab && <Start />}
          </Panel>
        );
      }}
    </view>
  );
}

function ViewChoice() {
  return () =>
    opened()?.file().markdown && (
      <Segmented
        label={t("draft-view")}
        value={view}
        options={[
          ["write", t("draft-view-write")],
          ...(hasRoomForBoth() ? [["both", t("draft-view-both")] as const] : []),
          ["read", t("draft-view-read")],
        ]}
        icons={(view) => VIEWS[view]}
        onChange={(view) => change({ view })}
      />
    );
}

function Window() {
  onCloseRequest(closeWindow);
  onKey((key) => !dialogOpen() && shortcut(key));
  return (
    <view class="size-full">
      {() => filesShown() && <Folder />}
      <view class="grow min-w-0 flex-col">
        <view class="shrink-0 items-center h-12 pl-2 pr-3 gap-1">
          <WindowDragRegion />
          {() =>
            folder() &&
            !settings().files &&
            hasRoomForFiles() && (
              <IconButton
                icon="sidebar-show"
                size={16}
                label={t("draft-sidebar-show")}
                onClick={() => change({ files: true })}
              />
            )
          }
          <Tabs />
          <ViewChoice />
          {() =>
            opened() && (
              <IconButton
                icon="search"
                size={16}
                keepFocus
                label={t("draft-search-find")}
                onClick={() => (searching() ? search(false) : find())}
              />
            )
          }
          <IconButton icon="settings" size={16} label={t("draft-preferences")} onClick={openPreferences} />
          <WindowControls />
        </view>
        <Pages />
      </view>
    </view>
  );
}

void start();
render(() => (
  <WindowFrame onResize={resize}>
    <Window />
  </WindowFrame>
));
