import { focusSearch, t, type MenuItem } from "@luft/kontur";
import { post } from "@lantharos/adler";
import { fileActions, openIn } from "../connections/apps.tsx";
import { connectionItems, isCloudDocument } from "../connections/index.ts";
import { showOwnKey } from "../encryption/share.tsx";
import { isPlace, parentOf, type Browser, type Entry } from "../model.ts";
import { pins } from "../navigation/address.tsx";
import { about } from "../sidebar/about.ts";
import { customize } from "../sidebar/look.tsx";
import { openServer } from "../navigation/servers/state.tsx";
import type { Tabs } from "../navigation/tabs.tsx";
import { sortMenu } from "./sort.ts";

const ctrl = t("rover-key-ctrl");
const alt = t("rover-key-alt");
const shift = t("rover-key-shift");

const item = (label: string, icon: string, run: () => void, hint?: string): MenuItem => ({
  label: t(label),
  icon,
  run,
  hint,
});
const given = (groups: (MenuItem | false | undefined)[][]) =>
  groups.map((group) => group.filter((item) => !!item)).filter((group) => group.length > 0);

const history = (app: Browser) => [
  app.canUndo() && item("ui-edit-undo", "undo-2", app.undo, `${ctrl}+Z`),
  app.canRedo() && item("ui-edit-redo", "redo-2", app.redo, `${ctrl}+${shift}+Z`),
];
const showHidden = (app: Browser): MenuItem => ({
  ...item("rover-more-show-hidden", "view-reveal", () => app.showHidden(!app.hidden()), `${ctrl}+H`),
  checked: app.hidden(),
});
const emptyTrash = (app: Browser) =>
  app.trash() && app.trashItems().length > 0 && item("rover-empty-trash", "trash", app.emptyTrash);
const refresh = (app: Browser) => item("rover-more-refresh", "refresh-cw", app.reload, "F5");

function trashed(app: Browser, entries: Entry[]) {
  const [only, ...others] = entries;
  return given([
    [app.trash() && item("rover-trash-restore", "archive-restore", app.recover)],
    [
      !others.length && !only!.directory && item("rover-menu-quick-look", "eye", () => app.inspect(true), "␣"),
      item("rover-menu-properties", "info", () => app.inspect(false), `${alt}+↵`),
    ],
    [
      app.trash() && {
        ...item("rover-menu-delete-permanently", "trash", app.remove, t("rover-key-delete")),
        destructive: true,
      },
    ],
  ]);
}

/** Opens every file, and every folder in a tab of its own. */
export function openSeveral(app: Browser, tabs: Tabs, entries: Entry[]) {
  if (app.trash()) return;
  for (const entry of entries) {
    if (entry.locked) continue;
    if (entry.directory) tabs.add(entry);
    else app.activate(entry);
  }
}

/** What can be done with the selected files. */
export function fileMenu(app: Browser, tabs: Tabs, entries: Entry[]): MenuItem[][] {
  if (entries.some(isCloudDocument)) return connectionItems(app, entries);
  if (app.inTrash()) return trashed(app, entries);
  const [first, ...others] = entries;
  const only = others.length ? undefined : first!;
  const real = !app.virtual();
  const folders = entries.every((entry) => entry.directory && !entry.locked);
  const inside = only?.directory && !only.locked ? only : undefined;
  const place = !!only && !!app.places()?.some((place) => place.uri === only.uri);
  const pinned = !!only && !!pins()?.some((pin) => pin.uri === only.uri);
  const more = given([
    fileActions(entries),
    [
      {
        label: t("rover-menu-copy-paths", { count: entries.length }),
        icon: "copy",
        run: app.copyPaths,
        hint: `${ctrl}+${shift}+C`,
      },
      real &&
        !!only &&
        !only.locked &&
        !place &&
        item(pinned ? "rover-menu-remove-from-sidebar" : "rover-menu-add-to-sidebar", "bookmark", () =>
          post("rover.pin", only.uri),
        ),
      real && folders && item("rover-menu-change-icon", "palette", () => customize(entries)),
    ],
    [
      real && !!inside && item("rover-menu-explore-space", "chart-pie", () => post("rover.space", inside.uri)),
      real && !!inside && item("rover-menu-open-in-terminal", "terminal", () => post("rover.terminal", inside.uri)),
    ],
    ...connectionItems(app, entries),
  ]);
  return given([
    [
      !!only && item("rover-open", only.directory ? "folder-open" : "external-link", () => app.activate(only), "↵"),
      !only && item("rover-open", "external-link", () => openSeveral(app, tabs, entries), "↵"),
      !!inside && item("rover-menu-open-in-tab", "windows", () => tabs.add(inside)),
      !!only &&
        app.searching() &&
        item("rover-menu-show-in-folder", "folder", () => app.revealIn(parentOf(only.uri), only.uri)),
      !!only && !only.directory && !only.locked && isPlace(only.uri) && openIn(only.uri),
      !!only && !only.directory && !only.locked && item("rover-menu-quick-look", "eye", () => app.inspect(true), "␣"),
    ],
    [
      real && item("ui-edit-cut", "scissors", () => app.copy(true), `${ctrl}+X`),
      item("ui-edit-copy", "copy", () => app.copy(false), `${ctrl}+C`),
      real && !!inside && app.canPasteFiles() && item("rover-paste-into", "clipboard", () => app.paste(inside.uri)),
    ],
    [
      real && item(only ? "rover-menu-rename" : "rover-menu-rename-several", "pencil", app.rename, "F2"),
      real && !!app.besides() && item("rover-menu-duplicate", "copy-plus", app.duplicate, `${ctrl}+${shift}+D`),
      real &&
        entries.every((entry) => entry.archive) &&
        item("rover-menu-extract-here", "archive-restore", () =>
          app.execute({ action: "extract", uris: entries.map((entry) => entry.uri) }),
        ),
      real && item("rover-menu-compress", "archive", () => app.ask({ type: "compress", entries })),
    ],
    [
      item("rover-menu-properties", "info", () => app.inspect(false), `${alt}+↵`),
      more.length > 0 && { label: t("rover-menu-more"), icon: "ellipsis", submenu: () => more },
    ],
    [
      real && {
        ...item(
          app.survey()?.trashless ? "rover-menu-delete-permanently" : "rover-menu-move-to-trash",
          "trash",
          app.remove,
          t("rover-key-delete"),
        ),
        destructive: true,
      },
    ],
  ]);
}

/** What can be done with the folder itself. */
export function folderMenu(app: Browser): MenuItem[][] {
  const real = !app.virtual();
  const here = app.location()!;
  return given([
    [
      real && item("rover-new-folder", "folder-plus", () => app.create("folder"), `${ctrl}+${shift}+N`),
      real && item("rover-new-file", "file-plus", () => app.create("file")),
      real && app.canPasteFiles() && item("ui-edit-paste", "clipboard", app.paste, `${ctrl}+V`),
      emptyTrash(app),
    ],
    history(app),
    [
      {
        label: t("rover-sort"),
        icon: "arrow-down-wide-narrow",
        submenu: () => sortMenu(app, app.view() !== "columns"),
      },
      real && showHidden(app),
      refresh(app),
    ],
    [
      real && item("rover-menu-search-here", "search", () => focusSearch(true), `${ctrl}+F`),
      real && item("rover-menu-explore-space", "chart-pie", () => post("rover.space", here)),
      real && item("rover-menu-terminal-here", "terminal", () => post("rover.terminal", here)),
      real && here !== "file:///" && item("rover-menu-properties", "info", () => about(here, "properties")),
    ],
    ...connectionItems(app, []),
  ]);
}

/** The toolbar’s last button. */
export function moreMenu(app: Browser): MenuItem[][] {
  return given([
    [emptyTrash(app)],
    history(app),
    [!app.virtual() && showHidden(app), refresh(app)],
    [
      item("rover-connect-to-server", "network-server", openServer),
      item("rover-my-key-title", "key-round", showOwnKey),
      ...connectionItems(app, []).flat(),
    ],
  ]);
}
