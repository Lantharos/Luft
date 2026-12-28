import { folderTint } from "./navigation/look.tsx";
import { feed, onKey, post } from "@lantharos/adler";
import { Reading, type Text } from "./preview/text";
import { loadSnippet, Snippet, Details } from "./preview/snippet";
import { Preview, previewKind } from "./preview/view";
import { Button, Dialog, Icon, IconButton, Scroll, Spinner, t } from "@luft/porcelain";
import { kind, label, type Browser, type Entry } from "./model.ts";

const folderColor = { light: "#cc8438", dark: "#ebb870" };
const fileColor = { light: "#6685ae", dark: "#a8c4e6" };
const photoShadow = { y: 2, blur: 5, color: "#00000024" };

export function Art(props: { entry: Entry; size: number; height: number; app: Browser }) {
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
      color={entry.directory ? (folderTint(entry.look?.color) ?? folderColor) : fileColor}
    />
  );
}

function Attribute(props: { name: string; value: string }) {
  return (
    <view class="flex-row items-center gap-3">
      <view class="text-[13px] text-muted shrink-0">{props.name}</view>
      <view class="grow min-w-0 truncate text-right text-[13px] text-text">{props.value}</view>
    </view>
  );
}

function Cover({ entries, icon }: { entries: Entry[]; icon: string }) {
  const photos: string[] = [];
  for (const entry of entries) {
    if (entry.thumbnail) photos.push(entry.thumbnail);
    if (photos.length === 3) break;
  }
  if (!photos.length) return <Icon name={icon} size={92} color={folderColor} />;
  return (
    <view class="relative items-center justify-center w-full h-full">
      {photos.reverse().map((photo, i) => {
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

export function Inspector({ app }: { app: Browser }) {
  return (
    <view class="flex-row shrink-0">
      <view class="w-px bg-line" />
      <view class="flex-col w-[216px] px-[19px] py-4">
        <Scroll>
          {() => {
            const selected = app.selectedEntries();
            const multi = selected.length > 1;
            const folders = selected.filter((item) => item.directory).length;
            const files = selected.length - folders;
            const summary = !folders
              ? "rover-properties-kind-files"
              : !files
                ? "rover-properties-kind-folders"
                : "rover-properties-kind-mixed";
            const entry = multi ? undefined : app.selected();
            const trash = app.location() === "trash:///";
            const folder = app.current();
            if (!folder) return;
            const snippet = loadSnippet(entry);
            const parent = selected.length ? folder : app.folder()?.path.at(-2);
            const icon = app.places()?.find((place) => place.uri === folder.uri)?.icon ?? folder.icon;
            return (
              <view class="flex-col">
                <view class="items-center justify-center h-[145px]">
                  {multi ? (
                    <Icon name="files" size={92} color={fileColor} />
                  ) : entry ? (
                    <Snippet data={snippet}>
                      <Art app={app} entry={entry} height={145} size={92} />
                    </Snippet>
                  ) : (
                    <Cover entries={app.files()} icon={icon} />
                  )}
                </view>
                <view class="mt-3 text-[17px] font-semibold text-text text-center truncate">
                  {multi ? t("rover-chooser-selected", { count: selected.length }) : entry ? entry.name : label(folder)}
                </view>
                <view class="mt-1 text-sm text-muted text-center truncate">
                  {multi
                    ? t(summary, { files, folders })
                    : entry
                      ? kind(entry)
                      : t("rover-details-items", { count: app.files().length })}
                </view>
                {(entry || multi) && (
                  <view class="mx-3 mt-4 flex-col">
                    {trash ? (
                      <Button label={t("rover-trash-restore")} onClick={app.recover} disabled={() => !!app.busy()} />
                    ) : multi ? (
                      <Button label={t("rover-menu-copy")} onClick={() => app.copy(false)} />
                    ) : (
                      <Button label={t("rover-open")} onClick={() => app.activate(entry!)} />
                    )}
                  </view>
                )}
                <view class="flex-col gap-[14px] mt-7">
                  {entry?.size && <Attribute name={t("rover-details-size")} value={entry.size} />}
                  <Details data={snippet} Row={Attribute} />
                  {entry?.modified && <Attribute name={t("rover-sort-modified")} value={entry.modified} />}
                  {entry?.original ? (
                    <view class="text-[13px] text-muted">{entry.original}</view>
                  ) : (
                    parent && <Attribute name={t("rover-details-where")} value={label(parent)} />
                  )}
                </view>
              </view>
            );
          }}
        </Scroll>
      </view>
    </view>
  );
}

interface Metadata {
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

export function Inspect({ app, entry, preview }: { app: Browser; entry: Entry; preview: boolean }) {
  const result = feed<[string, boolean, Metadata | null, string | null]>("rover.metadata");
  const media = preview && previewKind(entry);
  const text = preview && !entry.thumbnail && !entry.directory && !media && !entry.locked;
  const step = (by: number) => {
    const next = app.files()[app.selectedIndex() + by];
    if (!next) return;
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
          <Button label={t("rover-properties-done")} onClick={app.close} />
          {!app.inTrash() && (
            <Button
              label={t("rover-open")}
              onClick={() => {
                app.close();
                app.activate(entry);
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
          return info.text ? <Reading text={info.text} /> : <view class="text-sm text-muted">{t("rover-preview-binary")}</view>;
        return (
          <view class="flex-col gap-3">
            <view class="justify-center">
              <Art app={app} entry={entry} height={82} size={52} />
            </view>
            <view class="text-sm text-muted text-center truncate">{info.location}</view>
            <Attribute name={t("rover-properties-kind")} value={kind(entry)} />
            {entry.size && (
              <Attribute
                name={t("rover-properties-size")}
                value={t("rover-properties-file-size", { size: entry.size, bytes: entry.bytes })}
              />
            )}
            {info.target && <Attribute name={t("rover-properties-points-to")} value={info.target} />}
            {info.created && <Attribute name={t("rover-properties-created")} value={info.created} />}
            {info.modified && <Attribute name={t("rover-properties-modified")} value={info.modified} />}
            {info.owner && (
              <Attribute
                name={t("rover-properties-owner")}
                value={info.group ? t("rover-properties-owner-value", { owner: info.owner, group: info.group }) : info.owner}
              />
            )}
            {info.mode &&
              (info.identity && !app.virtual() ? (
                <Button
                  label={t("rover-properties-permissions") + " · " + info.mode}
                  onClick={() =>
                    app.ask({ type: "permissions", entry, mode: parseInt(info.mode!, 8), identity: info.identity! })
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
