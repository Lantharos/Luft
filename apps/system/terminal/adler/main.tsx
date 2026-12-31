import { createSignal, feed, type Child } from "@lantharos/adler";
import { colors, Dialogs, IconButton, openDialog, SidebarItem, WindowControls, WindowDragRegion } from "@luft/kontur";
import { Find } from "./find.tsx";
import { CloseDialog, PasteDialog } from "./dialogs.tsx";
import { type Layout, Panes } from "./panes.tsx";
import { Preferences } from "./preferences/index.tsx";
import { build, log, long, server } from "./sample.ts";
import { type Tab, TabMark, Tabs } from "./tabs.tsx";

const PANEL = 8;

const one: Tab[] = [{ title: "heron", state: "idle" }];
const many: Tab[] = [
  { title: "heron", state: "idle" },
  { title: "bun dev", state: "running" },
  { title: "cargo build", state: "running", progress: 0.67 },
  { title: "notes", state: "ringing" },
  { title: "deploy", state: "failed" },
];

const split: Layout = {
  split: "row",
  at: 0.56,
  first: { id: "tests", lines: build },
  second: {
    split: "column",
    at: 0.52,
    first: { id: "server", lines: server },
    second: { id: "log", lines: log },
  },
};

const scenes: Record<string, { tabs: Tab[]; layout: Layout; side?: boolean; open?: (close: () => void) => Child }> = {
  one: { tabs: one, layout: { id: "tests", lines: build } },
  split: { tabs: many, layout: split },
  side: { tabs: many, layout: split, side: true },
  find: { tabs: many, layout: { id: "tests", lines: build, find: "harbour", over: () => <Find value="harbour" /> } },
  long: {
    tabs: many,
    layout: {
      id: "tests",
      lines: long,
      from: "end",
      command: {
        line: {
          spans: [
            { text: "cargo", color: { light: "#33793a", dark: "#7aba7c" }, weight: 600 },
            { text: " build --release", color: { light: "#2a2a27", dark: "#e4e4de" } },
          ],
        },
        took: "1m 12s",
      },
    },
  },
  preferences: { tabs: many, layout: split, open: (close) => <Preferences onClose={close} /> },
  paste: { tabs: many, layout: split, open: (close) => <PasteDialog onClose={close} /> },
  close: { tabs: many, layout: split, open: (close) => <CloseDialog onClose={close} /> },
};

function Window({ name }: { name: string }) {
  const scene = scenes[name]!;
  const [current, activate] = createSignal(name === "long" ? 2 : 0);
  const [focused, focus] = createSignal("tests");
  if (scene.open) openDialog(scene.open);
  const buttons = (
    <>
      <IconButton icon="search" size={16} label="Find" onClick={() => {}} />
      <IconButton
        icon="settings"
        size={16}
        label="Preferences"
        onClick={() => openDialog((close) => <Preferences onClose={close} />)}
      />
    </>
  );
  return (
    <view
      class="w-full h-full glass text-label font-medium overflow-hidden"
      style={{ radius: 15, background: colors.glass, color: colors.text, direction: scene.side ? "row" : "column" }}
    >
      {scene.side ? (
        <view class="shrink-0 flex-col p-2 gap-[2px]" style={{ width: 218 }}>
          <view class="items-center h-9 mb-1 shrink-0">
            <WindowDragRegion />
            <view class="grow" />
            {buttons}
            <IconButton icon="plus" size={16} label="New tab" onClick={() => {}} />
          </view>
          {scene.tabs.map((tab, index) => (
            <SidebarItem
              icon="folder"
              label={tab.title}
              leading={<TabMark tab={tab} size={17} />}
              selected={() => current() === index}
              onClick={() => activate(index)}
            />
          ))}
        </view>
      ) : (
        <view class="shrink-0 items-center h-12 pl-2 pr-3 gap-1">
          <WindowDragRegion />
          <Tabs tabs={scene.tabs} current={current} activate={activate} />
          {buttons}
          <WindowControls />
        </view>
      )}
      <view
        class="grow min-w-0 min-h-0"
        style={{ padding: scene.side ? [PANEL, PANEL, PANEL, 0] : [0, PANEL, PANEL, PANEL] }}
      >
        <Panes layout={scene.layout} focused={focused} focus={focus} alone={!("split" in scene.layout)} />
        {scene.side && (
          <view class="absolute top-[18px] right-5">
            <WindowControls />
          </view>
        )}
      </view>
      <Dialogs />
    </view>
  );
}

export function Main() {
  const scene = feed<string>("terminal.scene");
  return <view class="size-full">{() => scene() && <Window name={scene()!} />}</view>;
}
