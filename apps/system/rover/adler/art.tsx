import { FolderIcon } from "./listing/folder";
import { classify, fileTints, fileMark } from "./listing/types.ts";
import { overview, Cover, Contents } from "./listing/overview.tsx";
import { folderTint } from "./navigation/look.tsx";
import { DefaultApp } from "./connections/apps.tsx";
import { createMemo, createSignal, feed, onCleanup, onKey, post, untrack } from "@lantharos/adler";
import { Reading, type Text } from "./preview/text";
import { loadSnippet, Snippet, Details } from "./preview/snippet";
import { formatted, office, documentPage, folderSamples, thumbnail, sourceUri } from "./preview/thumbnails";
import { Preview, previewKind, pagination } from "./preview/view";
import {
  bytes,
  colors,
  Button,
  Dialog,
  DialogSurface,
  enter,
  Icon,
  IconButton,
  Scroll,
  Spinner,
  Switch,
  t,
} from "@luft/kontur";
import { kind, label, type Browser, type Entry, type Place } from "./model.ts";

const photoShadow = { y: 2, blur: 5, color: "#00000024" };

interface SymbolProps {
  entry: Entry;
  size: number;
  app: Pick<Browser, "places">;
  grid?: boolean;
}

export function Art(props: SymbolProps & { height: number }) {
  const { entry, height } = props;
  const source = props.size < 48 && documentPage(entry) ? undefined : thumbnail(entry);
  const symbol = () => <SymbolArt {...props} />;
  if (!source) return symbol();
  const loading = untrack(source) === undefined;
  return () => {
    const src = source();
    return src ? (
      <image
        class="w-full"
        src={src}
        fit="contain"
        style={{ height, ...(loading ? enter(0, 0, 1, 140) : {}), iconShadow: height >= 100 ? photoShadow : undefined }}
      />
    ) : (
      symbol()
    );
  };
}

function SymbolArt({ entry, size, app, grid }: SymbolProps) {
  const folder = app.places()?.find((place) => place.uri === entry.uri);
  const name = entry.look?.icon ?? folder?.icon ?? entry.icon;
  if (entry.directory) {
    const samples = grid ? folderSamples(entry) : undefined;
    return <FolderIcon name={name} size={size} color={folderTint(entry.look?.color)} samples={samples} />;
  }
  const mark = fileMark(entry.name);
  return (
    <Icon
      name={entry.look?.icon ?? mark?.icon ?? name}
      size={size}
      color={mark?.color ?? fileTints[classify(false, entry.mimeType)]}
    />
  );
}

function Attribute(props: { name: string; value: string }) {
  return (
    <view class="flex-row items-center gap-2">
      <view class="text-caption text-muted shrink-0">{props.name}</view>
      <view class="grow min-w-0 truncate text-right text-caption text-text">{props.value}</view>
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
                <view class="mt-3 text-label font-semibold text-text text-center truncate-middle">{title}</view>
                {subtitle && <view class="mt-1 text-body text-muted text-center truncate">{subtitle}</view>}
                {"recover" in app && (entry || multi) && (
                  <view class="mt-4 items-center justify-center gap-1">
                    {!app.inTrash() &&
                      (multi ? (
                        <Button label={t("ui-edit-copy")} onClick={() => app.copy(false)} />
                      ) : (
                        <Button label={t("rover-open")} onClick={() => app.activate(entry!)} />
                      ))}
                    {preview && (
                      <IconButton label={t("rover-menu-quick-look")} icon="eye" onClick={() => app.inspect(true)} />
                    )}
                    <IconButton label={t("rover-menu-properties")} icon="info" onClick={() => app.inspect(false)} />
                  </view>
                )}
                {group && group.types.length > 0 && <Contents types={group.types} />}
                {(entry || size || (parent && selected.length > 0)) && (
                  <view class="flex-col gap-3 bg-raised rounded-group mt-3 p-3">
                    {size && <Attribute name={t("rover-details-size")} value={size} />}
                    <Details data={snippet} Row={Attribute} />
                    {entry?.modified && <Attribute name={t("rover-sort-modified")} value={entry.modified} />}
                    {entry?.original ? (
                      <view class="text-caption text-muted">{entry.original}</view>
                    ) : (
                      parent &&
                      selected.length > 0 && <Attribute name={t("rover-details-where")} value={label(parent)} />
                    )}
                  </view>
                )}
                {parent && !selected.length && (
                  <view
                    class="items-center gap-2 h-11 mt-3 px-3 rounded-group bg-raised hover:bg-hover"
                    accessibility={{ role: "button", label: t("rover-toolbar-parent") + " " + label(parent) }}
                    onClick={() => app.revealIn(parent.uri, folder.uri)}
                  >
                    <Icon name="arrow-up" size={15} color={colors.muted} />
                    <view class="grow min-w-0 text-caption truncate">{label(parent)}</view>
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

type InspectionResult = [string, boolean, Metadata | null, string | null];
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
  const result = feed<InspectionResult>("rover.metadata");
  if (!preview) return <Properties app={app} entry={entry} />;
  const media = previewKind(entry);
  const uri = sourceUri(entry);
  const text = (!entry.thumbnail || documentPage(entry)) && !entry.directory && !media && !entry.locked;
  const pager = pagination();
  const open =
    browser && !browser.inTrash()
      ? () => {
          app.close();
          browser.activate(entry);
        }
      : undefined;
  const step = (by: number) => {
    const next = app.files()[app.selectedIndex() + by];
    if (!next) return;
    if ("previewAt" in app) return app.previewAt(app.selectedIndex() + by);
    app.select(next.uri);
    app.ask({ type: "inspect", entry: next, preview: true });
  };
  const [raw, setRaw] = createSignal(false);
  const document = feed<InspectionResult>("rover.formatted");
  if (text) post("rover.inspect", [uri, true, formatted(entry)]);
  function toggleSource() {
    pager.reset();
    setRaw(!raw());
    post("rover.inspect", [uri, true, !raw()]);
  }
  onKey((key) => {
    if (key.key === "space" && !key.repeat) app.close();
    if (key.key === "Return" && !key.repeat) open?.();
    if (key.key === "Up" || (key.key === "Left" && media !== "audio" && media !== "video")) step(-1);
    if (key.key === "Down" || (key.key === "Right" && media !== "audio" && media !== "video")) step(1);
  });
  return (
    <DialogSurface
      title={t("rover-quicklook-label", { name: entry.name })}
      width={1120}
      height={780}
      onClose={app.close}
    >
      <view class="items-center gap-3 h-[60px] shrink-0 pl-[18px] pr-3">
        <SymbolArt entry={entry} size={28} app={app} />
        <view class="grow min-w-0 flex-col gap-0.5">
          <view class="text-body font-medium truncate-middle">{entry.name}</view>
          <view class="text-caption text-muted truncate">
            {() =>
              t(entry.directory ? "rover-quicklook-folder-subtitle" : "rover-quicklook-file-subtitle", {
                kind: kind(entry),
                size: bytes(entry.bytes),
                position: app.selectedIndex() + 1,
                count: app.files().length,
              })
            }
          </view>
        </view>
        {text && formatted(entry) && (
          <IconButton icon="code" label={t("rover-preview-source")} selected={raw} onClick={toggleSource} />
        )}
        {pager.controls}
        {open && <Button label={t("rover-open")} onClick={open} />}
        <IconButton icon="x" label={t("rover-close")} onClick={app.close} size={17} />
      </view>
      <view class="h-px shrink-0 bg-line" />
      <view class="grow min-h-0 items-center justify-center overflow-hidden bg-surface" style={enter(0, 0, 1, 160)}>
        {() => {
          if (media) return <Preview entry={entry} kind={media} pager={pager} />;
          if (text) {
            const data = formatted(entry) && !raw() ? document() : result();
            if (!data || data[0] !== uri || !data[1]) return <Spinner />;
            if (data[2]?.text) return <Reading text={data[2].text} pager={pager} />;
            if (office(entry)) return <Preview entry={entry} kind="image" pager={pager} />;
          }
          return (
            <view class="items-center justify-center w-[290px]">
              <Art app={app} entry={entry} height={250} size={144} />
            </view>
          );
        }}
      </view>
    </DialogSurface>
  );
}

function Properties({ app: browser, entry }: { app: Browser; entry: Entry }) {
  const result = feed<InspectionResult>("rover.metadata");
  const localChild = () =>
    browser.selected()?.uri === entry.uri || browser.folder()?.entries.some((item) => item.uri === entry.uri);
  post("rover.inspect", [entry.uri, false, false]);
  return (
    <Dialog
      title={entry.name}
      onClose={browser.close}
      actions={
        <>
          <Button label={t("ui-dialog-done")} onClick={browser.close} />
          {!browser.inTrash() && (
            <Button
              label={t("rover-open")}
              onClick={() => {
                browser.close();
                browser.activate(entry);
              }}
              primary
            />
          )}
        </>
      }
    >
      {() => {
        const data = result();
        if (!data || data[0] !== entry.uri || data[1]) return <Spinner />;
        const [, , info, error] = data;
        if (!info) return <view class="text-body text-muted">{error}</view>;
        return (
          <view class="flex-col gap-2">
            <view class="justify-center">
              <Art app={browser} entry={entry} height={82} size={52} />
            </view>
            <view class="text-body text-muted text-center truncate">{info.location}</view>
            <Attribute name={t("rover-properties-kind")} value={kind(entry)} />
            {entry.directory && <MeasuredSize entries={[entry]} />}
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
            {!entry.directory && !entry.locked && !browser.virtual() && entry.uri.startsWith("file:") && (
              <DefaultApp uri={entry.uri} closeProperties={browser.close} />
            )}
            {info.allowed !== null && info.identity && !browser.virtual() && localChild() && (
              <view class="items-center gap-2">
                <view class="grow text-caption">{t("rover-properties-allow-running")}</view>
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
              (info.identity && !browser.virtual() && localChild() ? (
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
