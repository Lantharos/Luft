import { bytes, enter, Icon, t } from "@luft/porcelain";
import type { FileKind } from "../../src/lib/utils/classify.ts";
import type { Entry } from "../model.ts";
import { thumbnail } from "../preview/thumbnails.ts";
import { FolderIcon } from "./folder";
import { classify, fileTints, symbols, fileColor } from "./types.ts";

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

export function Cover({ photos, icon }: { photos: Entry[]; icon: string }) {
  const sources = photos.map(thumbnail);
  const empty = () => <FolderIcon name={icon} size={92} color={icon === "files" ? fileColor : undefined} />;
  if (!sources.length) return empty();
  return (
    <view class="relative items-center justify-center w-full h-full">
      {() => !sources.some((source) => source?.()) && empty()}
      {sources.map((source, i) => {
        const level = sources.length - i - 1;
        return () => {
          const src = source?.();
          return (
            src && (
              <image
                class="absolute w-[132px] h-[90px]"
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
