import { t, type MenuItem } from "@lantharos/kontur";
import { holding } from "../connections/drives.tsx";
import { folders, item, path, uri } from "../connections/state.tsx";
import type { Browser, Entry } from "../model.ts";
import { changeWays } from "./change.tsx";
import { encrypt } from "./encrypt.tsx";
import { encryptionOptions, lockFolder } from "./folders.tsx";
import { shareEncrypted } from "./share.tsx";
import { unlock } from "./unlock.tsx";

interface Opened {
  kind: "file" | "folder";
  path: string;
}

export { lockFolder };

export const openEncrypted = (app: Browser, entry: Entry) =>
  unlock({
    app,
    entries: [entry],
    title: t(entry.directory ? "rover-unlock-vault-title" : "rover-unlock-title", { name: entry.name }),
    action: t("rover-unlock"),
    run: (close) => (unlocking, job) =>
      job.run<Opened>({ action: "open", path: path(entry), unlocking, token: null }, (opened) => {
        close();
        const folder = opened.kind === "folder" ? uri(opened.path) : app.location();
        if (folder === app.location()) app.reload();
        else app.visit(folder!);
      }),
  });

const decrypt = (app: Browser, entries: Entry[]) =>
  unlock({
    app,
    entries,
    title: t("rover-decrypt-title", { name: entries[0]!.name, count: entries.length }),
    action: t("rover-decrypt"),
    run: (close) => (unlocking, job) =>
      job.run({ action: "decrypt", paths: entries.map(path), unlocking }, () => {
        close();
        app.reload();
      }),
  });

export const openFolderItems = (app: Browser, folder: string): MenuItem[] => [
  item("rover-menu-lock", "lock", () => lockFolder(app, folder)),
  item("rover-vault-settings", "key-round", encryptionOptions),
];

export function encryptionItems(app: Browser, entries: Entry[]): MenuItem[] {
  if (app.virtual()) return [];
  const open = folders() ?? [];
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
    items.push(item("rover-menu-decrypt", "lock-open", () => decrypt(app, entries)));
    if (one) items.push(item("rover-menu-change-lock", "key-round", () => changeWays(app, first!)));
  } else if (entries.every((entry) => !entry.locked))
    items.push(item("rover-menu-encrypt", "lock", () => encrypt(app, entries)));
  if (one && !first!.directory)
    items.push(item("rover-menu-share-encrypted", "send", () => shareEncrypted(app, first!)));
  return items;
}
