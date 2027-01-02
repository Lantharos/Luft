import { createSignal, untrack } from "@lantharos/adler";
import { enter, Icon } from "@lantharos/kontur";
import type { Browser, Entry } from "../model.ts";
import { thumbnail } from "../preview/pictures/thumbnails.ts";
import { SymbolArt } from "./art.tsx";
import { EntryName } from "./name.tsx";

/** A picture that fills its place on the wall. Its name shows while the pointer is over it. */
export function Photo({ entry, app }: { entry: Entry; app: Browser | Pick<Browser, "places"> }) {
  const [over, hover] = createSignal(false);
  const source = thumbnail(entry, true);
  const loading = untrack(() => source?.()) === undefined;
  const renaming = () => "editing" in app && app.editing() === entry.uri;
  return (
    <view class="size-full items-center justify-center bg-raised" onHover={hover}>
      {() => {
        const src = source?.();
        if (src === undefined && source) return;
        if (!src) return <SymbolArt entry={entry} app={app} size={48} />;
        return (
          <image
            class="size-full"
            src={src}
            fit={entry.mimeType === "image/svg+xml" ? "contain" : "cover"}
            style={{ radius: 8, ...(loading ? enter(0, 0, 1, 180) : {}) }}
          />
        );
      }}
      {entry.mimeType!.startsWith("video/") && (
        <view
          class="absolute size-7 rounded-full items-center justify-center"
          style={{ inset: [8, 8, null, null], background: "#000000a0" }}
        >
          <Icon name="media-playback-start" size={14} color="#ffffff" />
        </view>
      )}
      {() =>
        (over() || renaming()) && (
          <view
            class="absolute rounded-small bg-popup"
            style={{ inset: [null, renaming() ? 8 : null, 8, 8], maxWidth: "92%" }}
          >
            <EntryName app={app} entry={entry}>
              {() => <view class="min-w-0 px-2 py-1 text-caption truncate-middle">{entry.name}</view>}
            </EntryName>
          </view>
        )
      }
    </view>
  );
}
