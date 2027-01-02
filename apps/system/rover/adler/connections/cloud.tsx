import { copyText, open, shortcutKey, type Key } from "@lantharos/adler";
import {
  ConfirmDialog,
  Dialog,
  Icon,
  localized,
  NavTile,
  openDialog,
  PromptDialog,
  showMessage,
  Tiles,
  colors,
  t,
  type MenuItem,
} from "@lantharos/kontur";
import {
  cloudDrives,
  cloudFolder,
  exportDocument,
  freeUp,
  keepOnDevice,
  renameDocument,
  shareLink,
  trashDocuments,
  webAddress,
  type Document,
  type Entry,
  type FileState,
} from "../commands.ts";
import { path, uri } from "../folder/entries.ts";
import { item } from "../menus/item.ts";
import type { Browser } from "../model.ts";
import { cloudAction } from "./action.ts";
import { addAccount, holding } from "./drives.tsx";

export { CloudDrives } from "./drives.tsx";

const documents = new WeakMap<Entry, Document>();
export const isCloudDocument = (entry: Entry) => documents.has(entry);
const compare = localized((_, language) => new Intl.Collator(language, { numeric: true }));
const marks = new WeakMap<Entry, FileState>();
const state = (entry: Entry) => marks.get(entry);
export function CloudMark({ entry }: { entry: Entry }) {
  const mark = state(entry);
  if (!mark) return null;
  const icon = mark === "online" ? "cloud" : mark === "syncing" ? "refresh-cw" : "check";
  return (
    <view class="shrink-0" accessibility={{ role: "label", label: t(`rover-cloud-mark-${mark}`) }}>
      <Icon name={icon} size={14} color={colors.muted} />
    </view>
  );
}

export function cloudListing(entries: Entry[], location: string | undefined): Entry[] {
  const current = cloudFolder();
  if (!current || !location || path({ uri: location }) !== current.folder || !holding(current.folder)) return entries;
  const names = new Set(entries.map((e) => e.name));
  const files = entries.map((entry) => {
    const mark = current.states[entry.name];
    if (!mark) return entry;
    const file = { ...entry };
    marks.set(file, mark);
    return file;
  });
  for (const doc of current.documents) {
    if (names.has(doc.name)) continue;
    const entry: Entry = {
      name: doc.name,
      uri: uri(current.folder + "/" + doc.name),
      icon: "text-x-generic",
      directory: false,
      locked: false,
      archive: false,
      hidden: false,
      mimeType: null,
      thumbnail: null,
      kind: t("rover-cloud-online-document"),
      timestamp: doc.modified,
      original: null,
      size: null,
      bytes: 0,
    };
    documents.set(entry, doc);
    marks.set(entry, "online");
    files.push(entry);
  }
  if (current.documents.length)
    files.sort((a, b) => Number(b.directory) - Number(a.directory) || compare().compare(a.name, b.name));
  return files;
}

export function openCloud(entry: Entry) {
  const doc = documents.get(entry);
  const drive = holding(path(entry));
  if (drive && drive.state !== "ready" && (doc || state(entry) === "online")) {
    showMessage(drive.name, t("rover-cloud-unreachable"));
    return true;
  }
  if (!doc) return false;
  open(doc.link);
  return true;
}

function rename(app: Browser, entry: Entry) {
  openDialog((close) => (
    <PromptDialog
      title={t("rover-menu-rename")}
      value={entry.name}
      confirm={t("rover-rename-confirm")}
      valid={(name) => !!name && !name.includes("/") && name !== entry.name}
      onConfirm={(name) => cloudAction(app, renameDocument(path(entry), name))}
      onClose={close}
    />
  ));
}

function askToTrash(app: Browser, entries: Entry[]) {
  openDialog((close) => (
    <ConfirmDialog
      title={
        entries.length === 1
          ? t("rover-cloud-remove-question", { name: entries[0]!.name })
          : t("rover-cloud-remove-several", { count: entries.length })
      }
      confirm={t("rover-document-trash")}
      onConfirm={() => {
        close();
        void cloudAction(app, trashDocuments(entries.map(path)));
      }}
      onClose={close}
    />
  ));
}

function saveAs(app: Browser, entry: Entry, { kind, formats }: Document) {
  openDialog((close) => (
    <Dialog title={t("rover-document-save-as")} onClose={close}>
      <Tiles columns={1}>
        {formats.map((format) => (
          <NavTile
            icon="download"
            label={t("rover-document-format", { kind, format })}
            trailing={<view />}
            onClick={() => {
              close();
              void cloudAction(app, exportDocument(path(entry), format), {
                doing: t("rover-document-saving", { name: entry.name }),
              });
            }}
          />
        ))}
      </Tiles>
    </Dialog>
  ));
}

function copyLinks(app: Browser, entries: Entry[]) {
  copyText(entries.map((e) => documents.get(e)!.link).join("\n"));
  app.tell({ title: t("rover-cloud-link-copied") });
}

export function documentShortcut(app: Browser, key: Key, entries: Entry[]) {
  if (key.repeat || !entries.every(isCloudDocument)) return;
  if (key.key === "F2" && entries.length === 1) rename(app, entries[0]!);
  if (key.key === "Delete") askToTrash(app, entries);
  if ((key.logo || key.ctrl) && shortcutKey(key) === "c") copyLinks(app, entries);
}

const removal = (app: Browser, entries: Entry[]): MenuItem => ({
  ...item("rover-document-trash", "trash", () => askToTrash(app, entries)),
  destructive: true,
});

const documentItems = (app: Browser, entry: Entry, doc: Document): MenuItem[][] => [
  [
    { label: t("rover-document-open", { kind: doc.kind }), icon: "external-link", onClick: () => openCloud(entry) },
    item("rover-menu-copy-link", "copy", () => copyLinks(app, [entry])),
    ...(doc.formats.length ? [item("rover-document-save-as", "download", () => saveAs(app, entry, doc))] : []),
  ],
  [item("rover-menu-rename", "pencil", () => rename(app, entry))],
  [removal(app, [entry])],
];

export function cloudItems(app: Browser, entries: Entry[]): MenuItem[][] {
  if (!entries.length)
    return cloudDrives() && !app.virtual() ? [[item("rover-cloud-add-account", "cloud", addAccount)]] : [];
  const first = entries[0]!;
  const doc = documents.get(first);
  if (doc && entries.length === 1) return documentItems(app, first, doc);
  const paths = entries.map(path);
  const drive = holding(paths[0]!);
  if (!drive || !paths.every((p) => holding(p) === drive)) return [];
  if (entries.some(isCloudDocument))
    return entries.every(isCloudDocument)
      ? [[item("rover-menu-copy-link", "copy", () => copyLinks(app, entries))], [removal(app, entries)]]
      : [];
  const result: MenuItem[] = [];
  if (!entries.every((e) => state(e) === "local"))
    result.push(item("rover-menu-keep-on-device", "hard-drive-download", () => cloudAction(app, keepOnDevice(paths))));
  if (entries.some((e) => state(e) !== "online"))
    result.push(
      item("rover-free-up-space", "cloud", () =>
        cloudAction(app, freeUp(paths), { doing: t("rover-cloud-freeing"), done: t("rover-cloud-freed") }),
      ),
    );
  if (entries.length === 1) {
    if (drive.shareLinks)
      result.push(
        item("rover-menu-copy-share-link", "copy", async () =>
          copyText(await cloudAction(app, shareLink(paths[0]!), { done: t("rover-cloud-link-copied") })),
        ),
      );
    if (drive.web)
      result.push(
        item("rover-menu-open-in-browser", "external-link", async () =>
          open(await cloudAction(app, webAddress(paths[0]!))),
        ),
      );
  }
  return [result];
}
