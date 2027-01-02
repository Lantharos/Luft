import { createSignal, onKey } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { bytes, Button, DialogSurface, enter, IconButton, Spinner, t } from "@lantharos/kontur";
import { Art, SymbolArt } from "../listing/art.tsx";
import { kind, type Browser, type Entry } from "../model.ts";
import { Reading } from "../preview/text/reading.tsx";
import { documentPage, formatted, office, sourceUri } from "../preview/pictures/thumbnails.ts";
import { pagination, Preview, previewKind } from "../preview/view.tsx";
import type { InspectionResult } from "../dialogs/properties/file.tsx";

type PickerPreview = Pick<Browser, "files" | "selectedIndex" | "places" | "close"> & {
  previewAt: (index: number) => void;
};

export function QuickLook({ app, entry }: { app: Browser | PickerPreview; entry: Entry }) {
  const browser = "previewAt" in app ? undefined : app;
  const result = feed<InspectionResult>("rover.metadata");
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
