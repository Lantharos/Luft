import { createMemo } from "@lantharos/adler";
import { app, launch, post } from "@lantharos/adler/shell";
import type { Item } from "../catalog.ts";
import { desktop, inventory, preview, type Installed } from "../store/data.ts";

const index = createMemo(() => {
  const keys = new Map<string, Installed>();
  const ids = new Map<string, Installed>();
  const packages = new Map<string, Installed>();
  for (const row of inventory() ?? []) {
    keys.set(row.key, row);
    if (row.source === "system") packages.set(row.id, row);
    else ids.set(row.id, row);
    if (row.listing) ids.set(row.listing, row);
    if (row.desktop) ids.set(row.desktop.replace(/\.desktop$/, ""), row);
    for (const id of row.otherDesktops) ids.set(id.replace(/\.desktop$/, ""), row);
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
    if (primary && record.desktop && !preview()) post("activate:schelf.launch", { key: record.key });
    else launch(launchId);
  }
  return { record, launchId, ready, start };
}
