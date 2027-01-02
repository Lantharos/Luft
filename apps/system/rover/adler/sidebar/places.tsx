import { createMemo, createSignal, open } from "@lantharos/adler";
import { createContextMenu, SidebarItem, WindowDragRegion, colors, t, type MenuItem } from "@lantharos/kontur";
import { about, editSidebar, places, sidebar, trashed, type Pin } from "../commands.ts";
import { openEncrypted } from "../encryption/index.ts";
import { isPlace, label } from "../folder/entries.ts";
import { folderMark, folderTint } from "../listing/art/types.ts";
import type { Browser } from "../model.ts";
import type { Tabs } from "../navigation/tabs.tsx";
import { customize } from "./look.tsx";

const keys: Record<string, string> = {
  "user-home": "home",
  "folder-documents": "documents",
  "folder-download": "downloads",
  "folder-music": "music",
  "folder-pictures": "pictures",
  "folder-videos": "videos",
  "user-trash": "trash",
};

/** What the sidebar lists, and the usual places it leaves out. */
export function listed() {
  const builtins = new Map<string, Pin>();
  builtins.set("recent", {
    key: "recent",
    uri: "recent:///",
    name: t("rover-place-recent"),
    icon: "document-open-recent",
    directory: true,
    locked: false,
    look: null,
  });
  for (const place of places()) {
    const key = keys[place.icon];
    if (key) builtins.set(key, { ...place, key, directory: true, locked: false, look: null });
  }
  const available = new Map(builtins);
  const { keys: order, pins } = sidebar();
  for (const entry of pins) available.set(entry.key, entry);
  const rows: Pin[] = [];
  for (const key of order) {
    const entry = available.get(key);
    if (entry) rows.push(entry);
    builtins.delete(key);
  }
  return { rows, hidden: [...builtins.values()] };
}

/** Shows the properties of something that isn’t among the files on screen. */
export const showProperties = async (app: Browser, uri: string) =>
  app.ask({ type: "inspect", entry: await about(uri), preview: false });

/** Empties the trash of every drive, or shows it when there’s nothing in it. */
async function emptyTrash(app: Browser) {
  const uris = await trashed();
  if (uris.length) app.ask({ type: "empty", uris, all: true });
  else app.visit("trash:///");
}

async function visit(app: Browser, { uri, directory, locked }: Pin) {
  if (directory) app.visit(uri);
  else if (locked) openEncrypted(app, await about(uri));
  else open(uri);
}
const restore = (key: string) => editSidebar({ action: "show", key });

export function Places({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const list = createMemo(listed);
  const [receiving, receive] = createSignal(false);
  const [insertion, insert] = createSignal<number | null>(null);
  let heights: number[] = [];
  const offset = (i: number) => heights.slice(0, i).reduce((a, b) => a + b, 0);
  const hiddenPlaces = (): MenuItem[] =>
    list().hidden.map((entry) => ({
      label: t("rover-place-show", { name: label(entry) }),
      icon: entry.icon,
      onClick: () => restore(entry.key),
    }));
  function choices(place: Pin): MenuItem[][] {
    const { uri, key, directory } = place;
    const opening: MenuItem[] = [{ label: t("rover-open"), icon: "folder-open", onClick: () => visit(app, place) }];
    if (directory)
      opening.push({ label: t("rover-place-open-in-new-tab"), icon: "windows", onClick: () => tabs.add(place) });
    if (isPlace(uri))
      opening.push({ label: t("rover-menu-properties"), icon: "info", onClick: () => showProperties(app, uri) });
    const row: MenuItem[] = [
      {
        label: t("rover-menu-remove-from-sidebar"),
        icon: "minus",
        onClick: () => editSidebar({ action: "remove", key }),
      },
    ];
    if (directory && key.includes("/"))
      row.unshift({
        label: t("rover-menu-change-icon"),
        icon: "palette",
        onClick: async () => customize([await about(uri)]),
      });
    const trash: MenuItem[] = [
      { label: t("rover-empty-trash"), icon: "trash", destructive: true, onClick: () => emptyTrash(app) },
    ];
    return [opening, row, hiddenPlaces(), key === "trash" ? trash : []];
  }
  const rest = createContextMenu(() => [hiddenPlaces()]);
  function add(uris: string[]) {
    receive(false);
    const { rows, hidden } = list();
    const fresh: string[] = [];
    for (const uri of uris) {
      if (!isPlace(uri) || rows.some((p) => p.uri === uri)) continue;
      const place = hidden.find((p) => p.uri === uri);
      if (place) void restore(place.key);
      else fresh.push(uri);
    }
    if (fresh.length) void editSidebar({ action: "add", uris: fresh });
  }
  function row(place: Pin, i: number, rows: Pin[]) {
    const prev = rows[i - 1];
    const groupStart =
      !!prev && (prev.key === "recent" || place.key === "trash" || prev.key.includes("/") !== place.key.includes("/"));
    const [over, hover] = createSignal(false);
    const { onMenu, menu } = createContextMenu(() => choices(place));
    let start = 0;
    return (
      <view
        class="flex-col shrink-0"
        onLayout={(_, height) => {
          heights[i] = height;
        }}
        onMenu={onMenu}
        onFiles={place.directory ? app.dropTarget(place.uri, () => app.visit(place.uri), hover) : undefined}
        onMiddleClick={() => (place.directory ? tabs.add(place) : visit(app, place))}
        onDrag={{
          start: (_, y) => {
            start = y;
          },
          move: (_, dy) => {
            let y = start + dy + offset(i);
            let slot = 0;
            while (slot < rows.length && y >= heights[slot]! / 2) y -= heights[slot++]!;
            insert(slot === i || slot === i + 1 ? null : slot);
          },
          end: () => {
            const slot = insertion();
            insert(null);
            if (slot !== null) void editSidebar({ action: "move", key: place.key, before: rows[slot]?.key ?? null });
          },
          cancel: () => insert(null),
        }}
      >
        {() => over() && <view class="absolute inset-0 bg-selected rounded-row" />}
        <SidebarItem
          groupStart={groupStart}
          icon={folderMark(place.look) ?? place.icon}
          tint={folderTint(place.look?.color)}
          label={label(place)}
          selected={() => app.location() === place.uri}
          onClick={() => visit(app, place)}
        />
        {() =>
          insertion() === i && (
            <view class="absolute top-0 left-2 right-2 h-0.5 rounded-full" style={{ background: colors.accent }} />
          )
        }
        {menu}
      </view>
    );
  }
  return (
    <view class="flex-col grow shrink-0">
      {() => {
        heights = [];
        return list().rows.map(row);
      }}
      <view
        class="grow shrink-0 min-h-9 justify-center items-center rounded-row"
        onMenu={rest.onMenu}
        onFiles={{ hover: receive, drop: add }}
        style={() => ({ background: receiving() ? colors.selected : undefined })}
      >
        <WindowDragRegion />
        {() => receiving() && <view class="text-body">{t("rover-sidebar-drop")}</view>}
        {() =>
          insertion() === list().rows.length && (
            <view class="absolute top-0 left-2 right-2 h-0.5 rounded-full" style={{ background: colors.accent }} />
          )
        }
        {rest.menu}
      </view>
    </view>
  );
}
