import { copyText, createSignal, feed, open, type Key } from "@lantharos/adler";
import { Button, Dialog, Icon, NavItem, TextField, colors, t, formats, language } from "@luft/porcelain";
import type { Browser, Entry } from "../model.ts";
import { addAccount, drives, holding } from "./drives.tsx";
import { close, cloudAction, item, Message, path, show, task, uri, type Item } from "./state.tsx";
export { CloudDrives } from "./drives.tsx";

interface Document {
  name: string;
  kind: string;
  modified: number;
  link: string;
  formats: string[];
}
const listing = feed<{ folder: string; states: Record<string, "online" | "local" | "syncing">; documents: Document[] }>(
  "rover.cloudFolder",
);
const documents = new WeakMap<Entry, Document>();
export const isCloudDocument = (entry: Entry) => documents.has(entry);
const compare = new Intl.Collator(language, { numeric: true });
type Mark = "online" | "local" | "syncing";
const marks = new WeakMap<Entry, Mark>();
const state = (entry: Entry) => marks.get(entry);
export function CloudMark({ entry }: { entry: Entry }) {
  const mark = state(entry);
  if (!mark) return null;
  const icon = mark === "online" ? "cloud" : mark === "syncing" ? "refresh-cw" : "check";
  return (
    <view class="shrink-0" accessibility={{ role: "label", label: t("rover-cloud-mark-" + mark) }}>
      <Icon name={icon} size={14} color={colors.muted} />
    </view>
  );
}

export function cloudListing(entries: Entry[], location: string | undefined): Entry[] {
  const current = listing();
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
      hidden: false,
      thumbnail: null,
      kind: t("rover-cloud-online-document"),
      modified: doc.modified ? new Date(doc.modified * 1000).toLocaleDateString(formats) : null,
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
    files.sort((a, b) => Number(b.directory) - Number(a.directory) || compare.compare(a.name, b.name));
  return files;
}

export function openCloud(entry: Entry) {
  const doc = documents.get(entry);
  const drive = holding(path(entry));
  if (drive && drive.state !== "ready" && (doc || state(entry) === "online")) {
    show(() => (
      <Dialog title={drive.name} onClose={close}>
        <view class="text-sm">{t("rover-cloud-unreachable")}</view>
      </Dialog>
    ));
    return true;
  }
  if (!doc) return false;
  open(doc.link);
  return true;
}

function rename(entry: Entry) {
  show((app) => {
    const job = task("cloud");
    const [name, edit] = createSignal(entry.name);
    const invalid = () => !name().trim() || name().includes("/") || name() === entry.name;
    const submit = () => {
      if (!invalid())
        job.run({ action: "rename", path: path(entry), name: name() }, () => {
          close();
          app.reload();
        });
    };
    return (
      <Dialog
        title={t("rover-menu-rename")}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("ui-dialog-cancel")} onClick={job.finish} />
            <Button primary label={t("rover-rename-confirm")} disabled={invalid} busy={job.busy} onClick={submit} />
          </>
        }
      >
        <view>
          <TextField autoFocus selectAll label={t("rover-menu-rename")} value={name} onChange={edit} onSubmit={submit} />
        </view>
        <Message text={job.error} />
      </Dialog>
    );
  });
}

function trashDocuments(entries: Entry[]) {
  const title =
    entries.length === 1
      ? t("rover-cloud-remove-question", { name: entries[0]!.name })
      : t("rover-cloud-remove-several", { count: entries.length });
  cloudAction(title, { action: "trash", paths: entries.map(path) }, () => {}, t("rover-document-trash"));
}

function copyLinks(entries: Entry[]) {
  copyText(entries.map((e) => documents.get(e)!.link).join("\n"));
}

export function documentShortcut(key: Key, entries: Entry[]) {
  if (key.repeat || !entries.every(isCloudDocument)) return;
  if (key.key === "F2" && entries.length === 1) rename(entries[0]!);
  if (key.key === "Delete") trashDocuments(entries);
  if ((key.logo || key.ctrl) && key.key.toLowerCase() === "c") copyLinks(entries);
}

function documentItems(entry: Entry, doc: Document): Item[] {
  const file = path(entry);
  const save = () =>
    show(() => (
      <Dialog title={t("rover-document-save-as")} onClose={close}>
        <view class="flex-col">
          {doc.formats.map((format) => (
            <NavItem
              icon="download"
              label={t("rover-document-format", { kind: doc.kind, format })}
              onClick={() =>
                cloudAction(
                  t("rover-document-saving", { name: entry.name }),
                  { action: "export", path: file, format },
                  () => {},
                )
              }
            />
          ))}
        </view>
      </Dialog>
    ));
  return [
    { label: t("rover-document-open", { kind: doc.kind }), icon: "external-link", run: () => openCloud(entry) },
    item("rover-menu-copy-link", "copy", () => copyText(doc.link)),
    ...(doc.formats.length ? [item("rover-document-save-as", "download", save)] : []),
    { ...item("rover-menu-rename", "pencil", () => rename(entry)), divider: true },
    { ...item("rover-document-trash", "trash", () => trashDocuments([entry])), divider: true },
  ];
}

export function cloudItems(app: Browser, entries: Entry[]): Item[] {
  if (!entries.length) return drives() && !app.virtual() ? [item("rover-cloud-add-account", "cloud", addAccount)] : [];
  const first = entries[0]!;
  const doc = documents.get(first);
  if (doc && entries.length === 1) return documentItems(first, doc);
  const paths = entries.map(path);
  const drive = holding(paths[0]!);
  if (!drive || !paths.every((p) => holding(p) === drive)) return [];
  if (entries.some(isCloudDocument))
    return entries.every(isCloudDocument)
      ? [
          item("rover-menu-copy-link", "copy", () => copyLinks(entries)),
          { ...item("rover-document-trash", "trash", () => trashDocuments(entries)), divider: true },
        ]
      : [];
  const result: Item[] = [];
  if (!entries.every((e) => state(e) === "local"))
    result.push(
      item("rover-menu-keep-on-device", "hard-drive-download", () =>
        cloudAction(t("rover-menu-keep-on-device"), { action: "keep", paths }, () => {}),
      ),
    );
  if (entries.some((e) => state(e) !== "online"))
    result.push(
      item("rover-free-up-space", "cloud", () => cloudAction(t("rover-cloud-freeing"), { action: "free", paths }, () => {})),
    );
  if (entries.length === 1) {
    if (drive.shareLinks)
      result.push(
        item("rover-menu-copy-share-link", "copy", () =>
          cloudAction(t("rover-menu-copy-share-link"), { action: "share", path: paths[0] }, copyText),
        ),
      );
    if (drive.web)
      result.push(
        item("rover-menu-open-in-browser", "external-link", () =>
          cloudAction(t("rover-menu-open-in-browser"), { action: "browser", path: paths[0] }, open),
        ),
      );
  }
  return result;
}
