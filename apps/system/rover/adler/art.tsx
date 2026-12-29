import { classify, fileTints, symbols, folderColor, fileColor } from "./listing/types.ts";
import type { FileKind } from "../src/lib/utils/classify.ts";
import { folderTint } from "./navigation/look.tsx";
import { DefaultApp } from "./connections/apps.tsx";
import { createMemo, feed, onCleanup, onKey, post } from "@lantharos/adler";
import { Reading, type Text } from "./preview/text";
import { loadSnippet, Snippet, Details } from "./preview/snippet";
import { Preview, previewKind } from "./preview/view";
import { bytes, colors, Button, Dialog, Icon, IconButton, Scroll, Spinner, Switch, t } from "@luft/porcelain";
import { kind, label, type Browser, type Entry, type Place } from "./model.ts";

const photoShadow = { y: 2, blur: 5, color: "#00000024" };

export function Art(props: { entry: Entry; size: number; height: number; app: Pick<Browser, "places"> }) {
  const { entry, size, height, app } = props;
  if (entry.thumbnail) {
    return (
      <image
        class="w-full rounded-md"
        src={entry.thumbnail}
        fit="contain"
        style={{ height, iconShadow: height >= 100 ? photoShadow : undefined }}
      />
    );
  }
  const folder = app.places()?.find((place) => place.uri === entry.uri);
  return (
    <Icon
      name={entry.look?.icon ?? folder?.icon ?? entry.icon}
      size={size}
      color={
        entry.directory ? (folderTint(entry.look?.color) ?? folderColor) : fileTints[classify(false, entry.mimeType)]
      }
    />
  );
}

function Attribute(props: { name: string; value: string }) {
  return (
    <view class="flex-row items-center gap-2">
      <view class="text-[13px] text-muted shrink-0">{props.name}</view>
      <view class="grow min-w-0 truncate text-right text-[13px] text-text">{props.value}</view>
    </view>
  );
}

function overview(entries: Entry[]) {
  const photos: string[] = [];
  const counts = new Map<FileKind, number>();
  const kinds = new Map<string, FileKind>();
  let size = 0;
  for (const entry of entries) {
    if (photos.length < 3 && entry.thumbnail) photos.push(entry.thumbnail);
    let type: FileKind = "folder";
    if (!entry.directory) {
      const mimeType = entry.mimeType ?? "";
      const cached = kinds.get(mimeType);
      if (cached) type = cached;
      else {
        type = classify(false, mimeType);
        kinds.set(mimeType, type);
      }
      size += entry.bytes;
    }
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const folders = counts.get("folder") ?? 0,
    files = entries.length - folders;
  const summary = !folders
    ? "rover-properties-kind-files"
    : !files
      ? "rover-properties-kind-folders"
      : "rover-properties-kind-mixed";
  return {
    photos: photos.reverse(),
    types: [...counts].sort((a, b) => b[1] - a[1]),
    summary: t(summary, { folders, files }),
    size: !folders && files ? bytes(size) : undefined,
  };
}

function Cover({ photos, icon }: { photos: string[]; icon: string }) {
  if (!photos.length) return <Icon name={icon} size={92} color={icon === "files" ? fileColor : folderColor} />;
  return (
    <view class="relative items-center justify-center w-full h-full">
      {photos.map((photo, i) => {
        const level = photos.length - i - 1;
        return (
          <image
            class="absolute w-[132px] h-[90px] rounded-[9px]"
            src={photo}
            fit="cover"
            style={{
              rotate: level === 2 ? -10 : level === 1 ? 8 : 0,
              x: level === 2 ? -11 : level === 1 ? 10 : 0,
              y: 9 - level * 8,
              iconShadow: { y: 3, blur: 8, color: "#00000055" },
            }}
          />
        );
      })}
    </view>
  );
}

function Contents({ types }: Pick<ReturnType<typeof overview>, "types">) {
  return (
    <view class="flex-col gap-2.5 bg-raised rounded-[15px] mt-4 p-3">
      <view class="text-sm font-semibold pb-1">{t("rover-details-contains")}</view>
      {types.map(([type, count]) => (
        <view class="items-center gap-2.5">
          <Icon name={symbols[type]} size={15} color={fileTints[type]} />
          <view class="grow min-w-0 truncate text-[13px]">{t("rover-group-" + type)}</view>
          <view class="text-[13px] tabular-nums text-muted">{count}</view>
        </view>
      ))}
    </view>
  );
}

type DetailsModel = Pick<Browser, "files" | "current" | "selectedEntries" | "places" | "inspect" | "revealIn"> & {
  folder: () => { path: Place[] } | undefined;
};
export function Inspector({ app }: { app: Browser | DetailsModel }) {
  const all = createMemo(() => overview(app.files()));
  return (
    <view class="flex-row shrink-0">
      <view class="w-px bg-line" />
      <view class="flex-col w-[244px] pl-3 pr-4 py-3">
        <Scroll>
          {() => {
            const folder = app.current();
            if (!folder) return;
            const selected = app.selectedEntries();
            const multi = selected.length > 1;
            const entry = multi ? undefined : selected[0];
            const group = entry ? undefined : multi ? overview(selected) : all();
            const snippet = loadSnippet(entry);
            const parent = selected.length ? folder : app.folder()?.path.at(-2);
            const icon = app.places()?.find((place) => place.uri === folder.uri)?.icon ?? folder.icon;
            const preview = entry && !entry.directory && !entry.locked;
            const title = multi
              ? t("rover-chooser-selected", { count: selected.length })
              : entry
                ? entry.name
                : label(folder);
            const subtitle = entry ? kind(entry) : multi ? group!.summary : null;
            const showPreview = !!entry || !!group?.types.length;
            const size = entry?.size ?? group?.size;
            return (
              <view class="flex-col">
                {showPreview && (
                  <view
                    class="items-center justify-center h-[145px]"
                    onClick={preview ? () => app.inspect(true) : undefined}
                    accessibility={preview ? { role: "button", label: t("rover-menu-quick-look") } : undefined}
                  >
                    {entry ? (
                      <Snippet data={snippet}>
                        <Art app={app} entry={entry} height={145} size={92} />
                      </Snippet>
                    ) : (
                      <Cover photos={group!.photos} icon={multi ? "files" : icon} />
                    )}
                  </view>
                )}
                <view class="mt-3 text-[17px] font-semibold text-text text-center truncate">{title}</view>
                {subtitle && <view class="mt-1 text-sm text-muted text-center truncate">{subtitle}</view>}
                {"recover" in app && (entry || multi) && (
                  <view class="mt-4 items-center justify-center gap-1">
                    {app.location() === "trash:///" ? (
                      <Button label={t("rover-trash-restore")} onClick={app.recover} disabled={() => !!app.busy()} />
                    ) : multi ? (
                      <Button label={t("ui-edit-copy")} onClick={() => app.copy(false)} />
                    ) : (
                      <Button label={t("rover-open")} onClick={() => app.activate(entry!)} />
                    )}
                    {preview && (
                      <IconButton label={t("rover-menu-quick-look")} icon="eye" onClick={() => app.inspect(true)} />
                    )}
                    <IconButton label={t("rover-menu-properties")} icon="info" onClick={() => app.inspect(false)} />
                  </view>
                )}
                {group && group.types.length > 0 && <Contents types={group.types} />}
                {(entry || size || (parent && selected.length > 0)) && (
                  <view class="flex-col gap-3 bg-raised rounded-[15px] mt-3 p-3">
                    {size && <Attribute name={t("rover-details-size")} value={size} />}
                    <Details data={snippet} Row={Attribute} />
                    {entry?.modified && <Attribute name={t("rover-sort-modified")} value={entry.modified} />}
                    {entry?.original ? (
                      <view class="text-[13px] text-muted">{entry.original}</view>
                    ) : (
                      parent &&
                      selected.length > 0 && <Attribute name={t("rover-details-where")} value={label(parent)} />
                    )}
                  </view>
                )}
                {parent && !selected.length && (
                  <view
                    class="items-center gap-2 h-11 mt-3 px-3 rounded-[14px] bg-raised hover:bg-hover"
                    accessibility={{ role: "button", label: t("rover-toolbar-parent") + " " + label(parent) }}
                    onClick={() => app.revealIn(parent.uri, folder.uri)}
                  >
                    <Icon name="arrow-up" size={15} color={colors.muted} />
                    <view class="grow min-w-0 text-[13px] truncate">{label(parent)}</view>
                    <Icon name="chevron-right" size={13} color={colors.muted} />
                  </view>
                )}
              </view>
            );
          }}
        </Scroll>
      </view>
    </view>
  );
}

interface Totals {
  bytes: number;
  files: number;
  folders: number;
  done: boolean;
}

const measurement = feed<[number, Totals]>("rover.measurement");
let serial = 0;
function MeasuredSize({ entries }: { entries: Entry[] }) {
  if (!entries.every((entry) => entry.uri.startsWith("file:") && !entry.locked)) return null;
  const token = ++serial;
  post("rover.measure", [token, entries.map((entry) => entry.uri)]);
  onCleanup(() => post("rover.measure", null));
  return () => {
    const result = measurement();
    const total = result?.[0] === token ? result[1] : undefined;
    return (
      <view class="items-center gap-2">
        {!total?.done && <Spinner />}
        <view class="grow min-w-0 flex-col">
          <Attribute
            name={t("rover-properties-size")}
            value={
              total
                ? t(total.folders ? "rover-properties-contents-folders" : "rover-properties-contents", {
                    size: bytes(total.bytes),
                    files: total.files,
                    folders: total.folders,
                  })
                : t("rover-properties-measuring")
            }
          />
        </view>
      </view>
    );
  };
}

export function Multiple({ app, entries }: { app: Browser; entries: Entry[] }) {
  const group = overview(entries);
  const parents = new Set(entries.map((entry) => entry.uri.slice(0, entry.uri.lastIndexOf("/"))));
  const parent = app.current();
  return (
    <Dialog
      title={t("rover-properties-items", { count: entries.length })}
      onClose={app.close}
      actions={<Button label={t("rover-properties-done")} onClick={app.close} />}
    >
      <Attribute name={t("rover-properties-kind")} value={group.summary} />
      {entries.every((entry) => entry.uri.startsWith("file:") && !entry.locked) ? (
        <MeasuredSize entries={entries} />
      ) : (
        group.size && <Attribute name={t("rover-properties-size")} value={group.size} />
      )}
      {parent && (
        <Attribute
          name={t("rover-properties-location")}
          value={parents.size > 1 ? t("rover-properties-several-folders") : label(parent)}
        />
      )}
      <Contents types={group.types} />
    </Dialog>
  );
}

export function Drive({ app, drive }: { app: Browser; drive: Place }) {
  const usage = feed<[string, string, [string, string, string] | null]>("rover.usage");
  post("rover.usage", drive.uri);
  return (
    <Dialog
      title={drive.uri === "file:///" ? label(drive) : drive.name}
      onClose={app.close}
      actions={
        <>
          <Button
            label={t("rover-free-up-space")}
            onClick={() => {
              app.close();
              post("rover.space", drive.uri);
            }}
          />
          <Button label={t("rover-properties-done")} onClick={app.close} />
        </>
      }
    >
      <view class="justify-center">
        <Icon name={drive.icon} size={58} />
      </view>
      <Attribute name={t("rover-properties-kind")} value={t("rover-properties-kind-drive")} />

      {() => {
        const result = usage();
        if (result?.[0] !== drive.uri) return <Spinner />;
        const [, location, space] = result;
        return (
          <view class="flex-col gap-2">
            <Attribute name={t("rover-properties-location")} value={location} />
            {space && (
              <Attribute
                name={t("rover-properties-size")}
                value={t("rover-properties-drive-size", { used: space[0], total: space[2] })}
              />
            )}
            {space && <Attribute name={t("rover-properties-free")} value={space[1]} />}
          </view>
        );
      }}
    </Dialog>
  );
}

interface Metadata {
  accessed: string | null;
  allowed: boolean | null;
  dimensions: [number, number] | null;
  location: string;
  identity: string | null;
  owner: string | null;
  group: string | null;
  mode: string | null;
  target: string | null;
  created: string | null;
  modified: string | null;
  text: Text | null;
}

type PickerPreview = Pick<Browser, "files" | "selectedIndex" | "places" | "close"> & {
  previewAt: (index: number) => void;
};
type Inspection = { entry: Entry } & ({ app: Browser; preview: boolean } | { app: PickerPreview; preview: true });

export function Inspect({ app, entry, preview }: Inspection) {
  const browser = "previewAt" in app ? undefined : app;
  const result = feed<[string, boolean, Metadata | null, string | null]>("rover.metadata");
  const media = preview && previewKind(entry);
  const localChild = () =>
    browser?.selected()?.uri === entry.uri || browser?.folder()?.entries.some((item) => item.uri === entry.uri);
  const text = preview && !entry.thumbnail && !entry.directory && !media && !entry.locked;
  const step = (by: number) => {
    const next = app.files()[app.selectedIndex() + by];
    if (!next) return;
    if ("previewAt" in app) return app.previewAt(app.selectedIndex() + by);
    app.select(next.uri);
    app.ask({ type: "inspect", entry: next, preview: true });
  };
  if (!media) post("rover.inspect", [entry.uri, text, entry.mimeType === "text/markdown"]);
  onKey((key) => {
    if (!preview) return;
    if (key.key === "space" && !key.repeat) app.close();
    if (key.key === "Up" || (key.key === "Left" && media !== "audio" && media !== "video")) step(-1);
    if (key.key === "Down" || (key.key === "Right" && media !== "audio" && media !== "video")) step(1);
  });
  return (
    <Dialog
      title={entry.name}
      width={preview ? (media === "audio" ? 480 : 720) : undefined}
      onClose={app.close}
      actions={
        <>
          {preview && (
            <>
              <IconButton
                icon="go-previous"
                label={t("rover-preview-previous-file")}
                disabled={() => app.selectedIndex() <= 0}
                onClick={() => step(-1)}
              />
              <IconButton
                icon="go-next"
                label={t("rover-preview-next-file")}
                disabled={() => app.selectedIndex() >= app.files().length - 1}
                onClick={() => step(1)}
              />
              <view class="grow" />
            </>
          )}
          <Button label={t("ui-dialog-done")} onClick={app.close} />
          {browser && !browser.inTrash() && (
            <Button
              label={t("rover-open")}
              onClick={() => {
                app.close();
                browser.activate(entry);
              }}
              primary
            />
          )}
        </>
      }
    >
      {() => {
        if (media) return <Preview entry={entry} kind={media} />;
        const data = result();
        if (!data || data[0] !== entry.uri || data[1] !== text) return <Spinner />;
        const [, , info, error] = data;
        if (!info) return <view class="text-sm text-muted">{error}</view>;
        if (preview && entry.thumbnail) return <Art app={app} entry={entry} size={100} height={400} />;
        if (text)
          return info.text ? (
            <Reading text={info.text} />
          ) : (
            <view class="text-sm text-muted">{t("rover-preview-binary")}</view>
          );
        return (
          <view class="flex-col gap-2">
            <view class="justify-center">
              <Art app={app} entry={entry} height={82} size={52} />
            </view>
            <view class="text-sm text-muted text-center truncate">{info.location}</view>
            <Attribute name={t("rover-properties-kind")} value={kind(entry)} />
            {!preview && entry.directory && <MeasuredSize entries={[entry]} />}
            {info.dimensions && (
              <Attribute
                name={t("rover-properties-dimensions")}
                value={t("rover-properties-pixels", {
                  width: String(info.dimensions[0]),
                  height: String(info.dimensions[1]),
                })}
              />
            )}
            {!entry.directory && entry.size && (
              <Attribute
                name={t("rover-properties-size")}
                value={t("rover-properties-file-size", { size: entry.size, bytes: entry.bytes })}
              />
            )}
            {info.target && <Attribute name={t("rover-properties-points-to")} value={info.target} />}
            {info.created && <Attribute name={t("rover-properties-created")} value={info.created} />}
            {info.modified && <Attribute name={t("rover-properties-modified")} value={info.modified} />}
            {info.accessed && <Attribute name={t("rover-properties-opened")} value={info.accessed} />}
            {!preview &&
              !entry.directory &&
              !entry.locked &&
              browser &&
              !browser.virtual() &&
              entry.uri.startsWith("file:") && <DefaultApp uri={entry.uri} closeProperties={app.close} />}
            {info.allowed !== null && info.identity && browser && !browser.virtual() && localChild() && (
              <view class="items-center gap-2">
                <view class="grow text-[13px]">{t("rover-properties-allow-running")}</view>
                <Switch
                  label={t("rover-properties-allow-running")}
                  checked={info.allowed}
                  onChange={(value) => post("rover.allow", [entry.uri, info.identity, value])}
                />
              </view>
            )}
            {info.owner && (
              <Attribute
                name={t("rover-properties-owner")}
                value={
                  info.group ? t("rover-properties-owner-value", { owner: info.owner, group: info.group }) : info.owner
                }
              />
            )}
            {info.mode &&
              (info.identity && browser && !browser.virtual() && localChild() ? (
                <Button
                  label={t("rover-properties-permissions") + " · " + info.mode}
                  onClick={() =>
                    browser.ask({ type: "permissions", entry, mode: parseInt(info.mode!, 8), identity: info.identity! })
                  }
                />
              ) : (
                <Attribute name={t("rover-properties-permissions")} value={info.mode} />
              ))}
          </view>
        );
      }}
    </Dialog>
  );
}
