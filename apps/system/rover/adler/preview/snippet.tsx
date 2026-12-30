import { after, feed, onCleanup, post, type Child } from "@lantharos/adler";
import { t, formats } from "@luft/porcelain";
import { isText } from "../../src/lib/utils/classify";
import type { Entry } from "../model";
import type { Text } from "./text";
import { formatted, office, sourceUri } from "./thumbnails";
import { time } from "./view";

interface Result {
  id: number;
  picture: boolean;
  text: Text | null;
  duration: number | null;
  dimensions: [number, number] | null;
  details: {
    created: number | null;
    dimensions: [number, number] | null;
    itemCount: number | null;
    linkTarget: string | null;
  };
}

let serial = 0;
const snippet = feed<Result>("rover.snippet");
type Data = () => Result | undefined;

function source(entry: Entry) {
  const mime = entry.mimeType ?? "";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf") return "pdf";
  if (formatted(entry)) return "formatted";
  if (office(entry)) return "text";
  return isText(mime) ? "text" : "details";
}

export function loadSnippet(entry: Entry | null | undefined): Data {
  if (!entry || entry.locked || !sourceUri(entry).startsWith("file:")) return () => undefined;
  const id = ++serial;
  const kind = source(entry);
  const cancel = after(180, () => post("rover.preview", { action: "snippet", id, uri: sourceUri(entry), kind }));
  onCleanup(() => {
    cancel();
    post("rover.preview", { action: "clearSnippet" });
  });
  return () => (snippet()?.id === id ? snippet() : undefined);
}

export function Snippet({ data, children }: { data: Data; children: Child }) {
  return () => {
    const result = data();
    if (result?.picture) return <image class="w-full h-full" src="frame:rover.snippet" fit="contain" />;
    if (!result?.text) return children;
    return (
      <view class="w-full h-full flex-col overflow-hidden rounded-lg bg-recess p-3" style={{ scrollFade: [0, 24] }}>
        <view class="shrink-0 text-xs text-text">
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
        {details.created !== null && (
          <Row
            name={t("rover-properties-created")}
            value={new Date(details.created * 1000).toLocaleDateString(formats)}
          />
        )}
        {details.linkTarget && <Row name={t("rover-properties-points-to")} value={details.linkTarget} />}
      </>
    );
  };
}
