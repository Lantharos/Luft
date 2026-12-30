import { colors, enter, Icon } from "@luft/porcelain";
import { Art } from "../art";
import type { Browser, Entry } from "../model";
import { folderTint } from "../navigation/look";
import { folderSamples, thumbnail, type Sample } from "../preview/thumbnails";
import { classify, folderColor, symbols } from "./types";

const marks: Record<string, string> = {
  "folder-documents": "file-text",
  "folder-download": "download",
  "folder-music": "music",
  "folder-pictures": "image",
  "folder-videos": "video",
};

function Sheet({ item, size, side }: { item: Sample; size: number; side: number }) {
  const source = thumbnail(item);
  const kind = classify(false, item.mimeType);
  return (
    <view
      class="absolute flex-col items-center"
      style={{
        width: size * 0.39,
        height: size * 0.49,
        x: side * size * 0.2,
        y: size * (side ? -0.085 : -0.125),
        rotate: side * 10,
        background: colors.soft,
        boxShadow: { y: 1, blur: 4, color: "#00000055" },
      }}
    >
      {() => {
        const src = source?.();
        return src ? (
          <image class="size-full" fit="cover" src={src} />
        ) : (
          <view class="items-center justify-center" style={{ height: size * 0.27 }}>
            <Icon name={symbols[kind]} color={colors.surface} size={size * 0.16} />
          </view>
        );
      }}
    </view>
  );
}

export function Folder({ entry, app, size }: { entry: Entry; app: Pick<Browser, "places">; size: number }) {
  const samples = folderSamples(entry);
  const color = folderTint(entry.look?.color) ?? folderColor;
  return () => {
    const items = samples?.();
    if (!items?.length) return <Art entry={entry} app={app} size={size} height={size} />;
    const mark = marks[app.places()?.find((place) => place.uri === entry.uri)?.icon ?? entry.icon];
    const sides = items.length === 1 ? [0] : [-1, 1, 0];
    return (
      <view class="relative items-center justify-center" style={{ width: size, height: size, ...enter(0, 0, 1, 140) }}>
        <Icon name="folder-back" size={size * 1.13} color={color} />
        {items.map((item, i) => (
          <Sheet item={item} size={size} side={sides[i]} />
        ))}
        <view class="absolute inset-0 items-center justify-center">
          <Icon name="folder-front" size={size * 1.13} color={color} />
        </view>
        {mark && (
          <view class="absolute" style={{ y: size * 0.19 }}>
            <Icon name={mark} size={size * 0.25} color={colors.surface} />
          </view>
        )}
      </view>
    );
  };
}
