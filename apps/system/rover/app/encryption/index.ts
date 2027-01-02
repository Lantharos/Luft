import { t, type MenuItem } from "@lantharos/kontur";
import { decrypt as decryptFiles, openLocked, openVaults, refresh, type Entry } from "../commands.ts";
import { holding } from "../connections/drives.tsx";
import { path, uri } from "../folder/entries.ts";
import { item } from "../menus/item.ts";
import type { Browser } from "../model.ts";
import { changeWays } from "./change.tsx";
import { encrypt } from "./encrypt.tsx";
import { encryptionOptions, lockFolder } from "./folders.tsx";
import { shareEncrypted } from "./share.tsx";
import { unlock } from "./unlock.tsx";

export { lockFolder };

export const openEncrypted = (app: Browser, entry: Entry) =>
  unlock({
    entries: [entry],
    title: t(entry.directory ? "rover-unlock-vault-title" : "rover-unlock-title", { name: entry.name }),
    action: t("rover-unlock"),
    run: async (unlocking) => {
      const opened = await openLocked(path(entry), unlocking);
      const folder = opened.kind === "folder" ? uri(opened.path) : app.location()!;
      if (folder === app.location()) void refresh();
      else app.visit(folder);
    },
  });

const decrypt = (entries: Entry[]) =>
  unlock({
    entries,
    title: t("rover-decrypt-title", { name: entries[0]!.name, count: entries.length }),
    action: t("rover-decrypt"),
    run: async (unlocking) => {
      await decryptFiles(entries.map(path), unlocking);
      void refresh();
    },
  });

export const openFolderItems = (app: Browser, folder: string): MenuItem[] => [
  item("rover-menu-lock", "lock", () => lockFolder(app, folder)),
  item("rover-vault-settings", "key-round", encryptionOptions),
];

export function encryptionItems(app: Browser, entries: Entry[]): MenuItem[] {
  if (app.virtual()) return [];
  const open = openVaults();
  if (!entries.length) {
    const current = path({ uri: app.location() ?? "" });
    const folder = open.find((held) => current === held || current.startsWith(held + "/"));
    return folder ? openFolderItems(app, folder) : [];
  }
  const paths = entries.map(path);
  if (paths.some((path) => !path || holding(path))) return [];
  const [first] = entries;
  const one = entries.length === 1;
  if (paths.some((path) => open.includes(path)))
    return one ? [item("rover-menu-lock", "lock", () => lockFolder(app, paths[0]!))] : [];
  const items: MenuItem[] = [];
  if (entries.every((entry) => entry.locked)) {
    items.push(item("rover-menu-decrypt", "lock-open", () => decrypt(entries)));
    if (one) items.push(item("rover-menu-change-lock", "key-round", () => changeWays(first!)));
  } else if (entries.every((entry) => !entry.locked))
    items.push(item("rover-menu-encrypt", "lock", () => encrypt(entries)));
  if (one && !first!.directory) items.push(item("rover-menu-share-encrypted", "send", () => shareEncrypted(first!)));
  return items;
}
