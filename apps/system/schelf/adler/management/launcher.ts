import { createMemo } from "@lantharos/adler";
import { app, launch } from "@lantharos/adler/shell";
import type { Item } from "../catalog.ts";
import { inventory, preview, type Entry } from "../commands.ts";
import { desktop, entryName } from "../store/data.ts";
import { openInstalled } from "./opening.tsx";

const index = createMemo(() => {
  const keys = new Map<string, Entry>();
  const ids = new Map<string, Entry>();
  const packages = new Map<string, Entry>();
  for (const row of inventory() ?? []) {
    keys.set(row.key, row);
    if (row.source === "system") packages.set(row.id, row);
    else ids.set(row.id, row);
    if (row.listing) ids.set(row.listing, row);
    if (row.desktop) ids.set(entryName(row.desktop), row);
    for (const file of row.otherDesktops) ids.set(entryName(file), row);
  }
  return { keys, ids, packages };
});

export function installedRecord(item: Item) {
  const { keys, ids, packages } = index();
  return item.record
    ? keys.get(item.record)
    : item.origin === "fedora" && item.package
      ? packages.get(item.package)
      : ids.get(item.id);
}

export function launcher(item: Item) {
  const record = installedRecord(item);
  const primary = record && !record.otherDesktops.includes(item.id + ".desktop");
  const launchId = primary ? desktop(record) : item.id;
  const ready = !!inventory() && record?.block?.action !== "block" && app(launchId).launchable;
  function start() {
    if (primary && record.desktop && !preview()) void openInstalled(record);
    else launch(launchId);
  }
  return { record, launchId, ready, start };
}
