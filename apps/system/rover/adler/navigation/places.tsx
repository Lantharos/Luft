import { createEffect, createMemo, createSignal, feed, open, post } from "@lantharos/adler";
import { SidebarItem, WindowDragRegion, colors, t } from "@luft/porcelain";
import { ContextMenu, type Item } from "../actions.tsx";
import { type Browser, type Entry, label } from "../model.ts";
import { sidebar, type Pin } from "./address.tsx";
import { folderTint } from "./look.tsx";
import type { Tabs } from "./tabs.tsx";

const keys: Record<string, string> = {
  "user-home": "home",
  "folder-documents": "documents",
  "folder-download": "downloads",
  "folder-music": "music",
  "folder-pictures": "pictures",
  "folder-videos": "videos",
  "user-trash": "trash",
};

export function places(app: Pick<Browser, "places">) {
  const builtins = new Map<string, Pin>();
  builtins.set("recent", {
    key: "recent",
    uri: "recent:///",
    name: t("rover-place-recent"),
    icon: "document-open-recent",
    directory: true,
    look: null,
  });
  for (const place of app.places() ?? []) {
    const key = keys[place.icon];
    if (key) builtins.set(key, { ...place, key, directory: true, look: null });
  }
  const available = new Map(builtins);
  const data = sidebar();
  for (const entry of data?.pins ?? []) available.set(entry.key, entry);
  const rows: Pin[] = [];
  for (const key of data?.keys ?? []) {
    const entry = available.get(key);
    if (entry) rows.push(entry);
    builtins.delete(key);
  }
  return { rows, hidden: [...builtins.values()] };
}

const visit = (app: Browser, place: Pin) => (place.directory ? app.visit(place.uri) : open(place.uri));
const restore = (key: string) => post("rover.sidebar", { action: "show", key });

export function Places({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const list = createMemo(() => places(app));
  const info = feed<Entry>("rover.placeInfo");
  createEffect(() => {
    const entry = info();
    if (entry) app.ask({ type: "inspect", entry, preview: false });
  });
  const [receiving, receive] = createSignal(false);
  const [insertion, insert] = createSignal<number | null>(null);
  let heights: number[] = [];
  let at: [number, number] = [0, 0];
  let target: Pin | undefined;
  const offset = (i: number) => heights.slice(0, i).reduce((a, b) => a + b, 0);
  function menu(x: number, y: number, place?: Pin) {
    if (app.busy() || (!place && !list().hidden.length)) return;
    target = place;
    at = [x, y];
    app.setMenu("places");
  }
  function choices() {
    const items: Item[] = [];
    const place = target;
    if (place) {
      const { uri, key } = place;
      items.push({ label: t("rover-open"), icon: "folder-open", run: () => visit(app, place) });
      if (place.directory)
        items.push({ label: t("rover-place-open-in-new-tab"), icon: "windows", run: () => tabs.add(place) });
      if (uri.startsWith("file:"))
        items.push({ label: t("rover-menu-properties"), icon: "info", run: () => post("rover.placeInfo", uri) });
      items.push({
        divider: true,
        label: t("rover-menu-remove-from-sidebar"),
        icon: "minus",
        run: () => post("rover.sidebar", { action: "remove", key }),
      });
    }
    list().hidden.forEach((entry, i) =>
      items.push({
        divider: i === 0,
        label: t("rover-place-show", { name: label(entry) }),
        icon: entry.icon,
        run: () => restore(entry.key),
      }),
    );
    return items;
  }
  function add(uris: string[]) {
    receive(false);
    const { rows, hidden } = list();
    const fresh: string[] = [];
    for (const uri of uris) {
      if (!uri.startsWith("file:") || rows.some((p) => p.uri === uri)) continue;
      const place = hidden.find((p) => p.uri === uri);
      if (place) restore(place.key);
      else fresh.push(uri);
    }
    if (fresh.length) post("rover.sidebar", { action: "add", uris: fresh });
  }
  function row(place: Pin, i: number, rows: Pin[]) {
    const prev = rows[i - 1];
    const groupStart =
      !!prev &&
      (prev.key === "recent" || place.key === "trash" || prev.key.startsWith("/") !== place.key.startsWith("/"));
    const [over, hover] = createSignal(false);
    let start = 0;
    return (
      <view
        class="flex-col shrink-0"
        onLayout={(_, height) => {
          heights[i] = height;
        }}
        onMenu={(x, y) => menu(x, y + offset(i), place)}
        onFiles={place.directory ? app.dropTarget(place.uri, () => app.visit(place.uri), hover) : undefined}
        onMiddleClick={() => (place.directory ? tabs.add(place) : open(place.uri))}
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
            if (slot !== null)
              post("rover.sidebar", { action: "move", key: place.key, before: rows[slot]?.key ?? null });
          },
          cancel: () => insert(null),
        }}
      >
        {() => over() && <view class="absolute inset-0 bg-selected rounded-[11px]" />}
        <SidebarItem
          groupStart={groupStart}
          icon={place.look?.icon || place.icon}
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
        class="grow shrink-0 min-h-9 justify-center items-center rounded-[11px]"
        onMenu={(x, y) => menu(x, y + offset(list().rows.length))}
        onFiles={{ hover: receive, drop: add }}
        style={() => ({ background: receiving() ? colors.selected : undefined })}
      >
        <WindowDragRegion />
        {() => receiving() && <view class="text-sm">{t("rover-sidebar-drop")}</view>}
        {() =>
          insertion() === list().rows.length && (
            <view class="absolute top-0 left-2 right-2 h-0.5 rounded-full" style={{ background: colors.accent }} />
          )
        }
      </view>
      <ContextMenu app={app} id="places" point={() => at} choices={choices} />
    </view>
  );
}
