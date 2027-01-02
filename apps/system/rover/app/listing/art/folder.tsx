import { colors, enter, Icon, type IconName } from "@lantharos/kontur";
import type { Accessor, Color } from "@lantharos/adler";
import type { Sample } from "../../commands.ts";
import { thumbnail } from "../../preview/pictures/thumbnails.ts";
import { classify, folderColor, symbols } from "./types.ts";

const marks: Partial<Record<IconName, IconName>> = {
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

export function FolderIcon({
  name,
  size,
  color = folderColor,
  stamp,
  samples,
}: {
  name: IconName;
  size: number;
  color?: Color;
  /** An icon that was chosen for it, shown on its front. */
  stamp?: IconName | null;
  samples?: Accessor<Sample[] | undefined>;
}) {
  const mark = stamp ?? marks[name];
  if (size < 48 || (name !== "folder" && !mark)) return <Icon name={stamp ?? name} size={size} color={color} />;
  const drawing = size * 1.13;
  return (
    <view class="relative items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <Icon name="folder-back" size={drawing} color={color} />
      {() => {
        const items = samples?.();
        if (!items?.length) return;
        const sides = items.length === 1 ? [0] : [-1, 1, 0];
        return (
          <view class="absolute inset-0 items-center justify-center" style={enter(0, 3, 1, 140)}>
            {items.map((item, i) => (
              <Sheet item={item} size={size} side={sides[i]} />
            ))}
          </view>
        );
      }}
      <view class="absolute inset-0 items-center justify-center">
        <Icon name="folder-front" size={drawing} color={color} />
      </view>
      <view class="absolute" style={mark ? { y: size * 0.19 } : { x: -size * 0.27, y: size * 0.25 }}>
        <Icon name={mark ?? "folder-stamp"} size={size * 0.27} color={colors.surface} />
      </view>
    </view>
  );
}
