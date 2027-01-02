import { bytes, enter, Icon, t, type IconName } from "@lantharos/kontur";
import type { Entry } from "../commands.ts";
import type { FileKind } from "../files/classify.ts";
import { FolderIcon } from "../listing/art/folder.tsx";
import { classify, fileTints, symbols, fileColor } from "../listing/art/types.ts";
import { thumbnail } from "../preview/pictures/thumbnails.ts";

export function overview(entries: Entry[]) {
  const photos: Entry[] = [];
  const counts = new Map<FileKind, number>();
  const kinds = new Map<string, FileKind>();
  let size = 0;
  for (const entry of entries) {
    if (photos.length < 3 && !entry.locked && entry.mimeType?.startsWith("image/")) photos.push(entry);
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

export function Cover({ photos, icon, samples }: { photos: Entry[]; icon: IconName; samples: Entry[] }) {
  const sources = photos.map((photo) => thumbnail(photo));
  const empty = () => (
    <FolderIcon name={icon} size={108} color={icon === "files" ? fileColor : undefined} samples={() => samples} />
  );
  if (!sources.length) return empty();
  return (
    <view class="relative items-center justify-center w-full h-full">
      {() => !sources.some((source) => source?.()) && <view class="absolute left-0">{empty()}</view>}
      {sources.map((source, i) => {
        const level = sources.length - i - 1;
        return () => {
          const src = source?.();
          return (
            src && (
              <image
                class="absolute w-[156px] h-[106px] rounded-small"
                src={src}
                fit="cover"
                style={{
                  ...enter(0, 4, 0.97, 170),
                  rotate: level === 2 ? -10 : level === 1 ? 8 : 0,
                  x: level === 2 ? -11 : level === 1 ? 10 : 0,
                  y: 9 - level * 8,
                  iconShadow: { y: 3, blur: 8, color: "#00000055" },
                }}
              />
            )
          );
        };
      })}
    </view>
  );
}

export function Contents({ types }: Pick<ReturnType<typeof overview>, "types">) {
  return (
    <view class="flex-col gap-3">
      <view class="h-2 gap-[3px]">
        {types.map(([type, count]) => (
          <view class="rounded-full" style={{ grow: count, width: 0, minWidth: 8, background: fileTints[type] }} />
        ))}
      </view>
      <view class="flex-col gap-2.5">
        {types.map(([type, count]) => (
          <view class="items-center gap-2.5">
            <Icon name={symbols[type]} size={15} color={fileTints[type]} />
            <view class="grow min-w-0 truncate text-caption">{t(`rover-group-${type}`)}</view>
            <view class="text-caption tabular-nums text-muted">{count}</view>
          </view>
        ))}
      </view>
    </view>
  );
}
