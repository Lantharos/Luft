import { after, createSignal, onCleanup, type Accessor, type Child } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import { forgetSnippet, snippet, type Entry, type Snippet as Look, type SnippetOf } from "../../commands.ts";
import { isText } from "../../files/classify.ts";
import { when } from "../../folder/entries.ts";
import { formatted, office, sourceUri } from "../pictures/thumbnails.ts";
import { time } from "../view.tsx";

type Data = Accessor<Look | undefined>;

function source(entry: Entry): SnippetOf {
  const mime = entry.mimeType ?? "";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf") return "pdf";
  if (formatted(entry)) return "formatted";
  if (office(entry)) return "text";
  return isText(mime) ? "text" : "details";
}

/** Takes a look at a file once it has been selected for a moment. */
export function loadSnippet(entry: Entry | null | undefined): Data {
  if (!entry || entry.locked || !sourceUri(entry).startsWith("file:")) return () => undefined;
  const [look, show] = createSignal<Look | undefined>(undefined);
  let wanted = true;
  const cancel = after(180, async () => {
    const found = await snippet(sourceUri(entry), source(entry));
    if (wanted && found) show(found);
  });
  onCleanup(() => {
    wanted = false;
    cancel();
    void forgetSnippet();
  });
  return look;
}

export function Snippet({ data, children }: { data: Data; children: Child }) {
  return () => {
    const result = data();
    if (result?.picture) return <image class="w-full h-full" src="frame:snippet" fit="contain" />;
    if (!result?.text) return children;
    return (
      <view class="w-full h-full flex-col overflow-hidden rounded-small bg-recess p-3" style={{ scrollFade: [0, 24] }}>
        <view class="shrink-0 text-caption text-text">
          {result.text.blocks
            .filter(([kind]) => kind !== "link")
            .slice(0, 8)
            .map(([, value]) => value)
            .join("\n\n")
            .slice(0, 480)}
        </view>
      </view>
    );
  };
}

export function Details({ data, Row }: { data: Data; Row: (props: { name: string; value: string }) => Child }) {
  return () => {
    const result = data();
    if (!result) return;
    const { details, duration } = result;
    const size = details.dimensions ?? result.dimensions;
    return (
      <>
        {details.itemCount !== null && (
          <Row name={t("rover-details-contains")} value={t("rover-details-items", { count: details.itemCount })} />
        )}
        {size && (
          <Row
            name={t("rover-properties-dimensions")}
            value={t("rover-details-dimensions", { width: String(size[0]), height: String(size[1]) })}
          />
        )}
        {duration !== null && <Row name={t("rover-details-duration")} value={time(duration)} />}
        {details.created !== null && <Row name={t("rover-properties-created")} value={when(details.created)} />}
        {details.linkTarget && <Row name={t("rover-properties-points-to")} value={details.linkTarget} />}
      </>
    );
  };
}
