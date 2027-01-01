import { Button, bytes, createTooltip, Icon, IconButton, colors, SelectTile, SliderTile, t, TextField, Tiles } from "@luft/kontur";
import { createSignal } from "@lantharos/adler";
import { filesystemLabel } from "../format.ts";
import type { Filesystem } from "../state/types.ts";
import { create, format, place, remove, rename } from "./edits.ts";
import type { Limits } from "./limits.ts";
import { MiB, type Part, type Span } from "./model.ts";

const KEEP = "keep";
const FILESYSTEMS: Filesystem[] = ["ext4", "btrfs", "exfat", "ntfs", "vfat"];

function Note({ text }: { text: string }) {
  const { hover, tooltip } = createTooltip(text);
  return (
    <view class="size-8 items-center justify-center" onHover={hover} accessibility={{ role: "label", label: text }}>
      <Icon name="info" size={16} color={colors.muted} />
      {tooltip}
    </view>
  );
}

function Name({ part }: { part: Part }) {
  const [text, write] = createSignal(part.label);
  return (
    <view class="grow flex-col justify-between gap-2 rounded-group bg-raised px-3.5 pt-3 pb-3.5">
      <view class="text-body font-medium px-0.5">{t("disks-editor-name")}</view>
      <TextField
        label={t("disks-editor-name")}
        placeholder={t("disks-untitled")}
        value={text}
        onChange={write}
        onSubmit={() => rename(part, text().trim())}
      />
    </view>
  );
}

/** Everything about the partition that’s picked, each change added to the plan. */
export function PartInspector({ part, limits }: { part: Part; limits: Limits }) {
  const fresh = part.pending || part.replaced;
  const most = Math.min(limits.largest, limits.after - part.offset);
  const options = [
    ...(fresh ? [] : [[KEEP, t("disks-editor-keep")] as const]),
    ...FILESYSTEMS.map(
      (filesystem) =>
        [
          filesystem,
          fresh ? filesystemLabel(filesystem) : t("disks-editor-erase-as", { filesystem: filesystemLabel(filesystem) }),
        ] as const,
    ),
  ];
  return (
    <view class="flex-col gap-3">
      <view class="items-center gap-1 pl-4">
        <view class="grow min-w-0 items-center gap-2.5">
          <view class="min-w-0 text-title font-semibold truncate">{part.title}</view>
          <view class="shrink-0 text-body text-muted">
            {part.pending ? t("disks-editor-new") : part.used === null ? "" : t("disks-used", { size: bytes(part.used) })}
          </view>
        </view>
        {limits.notes.length > 0 && <Note text={limits.notes.join(" ")} />}
        <IconButton icon="sliders-horizontal" label={t("disks-editor-settings")} onClick={() => {}} />
        {!part.system && <IconButton icon="trash-2" label={t("disks-editor-delete")} onClick={() => remove(part)} />}
      </view>
      <SliderTile
        big
        label={t("disks-editor-size")}
        current={() => part.size}
        min={limits.smallest}
        max={Math.max(most, limits.smallest + MiB)}
        step={MiB}
        apply={(size) => place(part, part.offset, size)}
        format={bytes}
        disabled={() => limits.smallest === most}
        trailing={<Button label={t("disks-editor-exact")} onClick={() => {}} />}
      />
      {!part.system && (
        <Tiles>
          <SelectTile
            icon="eraser"
            label={t("disks-editor-format")}
            current={() => (fresh ? part.filesystem : KEEP)}
            options={options}
            choose={(value) => value !== KEEP && format(part, value)}
          />
          <Name part={part} />
        </Tiles>
      )}
    </view>
  );
}

export function FreeInspector({ gap, removable }: { gap: Span; removable: boolean }) {
  return (
    <view class="items-center gap-4 rounded-group bg-raised px-5 py-4">
      <view class="grow text-title font-semibold">{t("disks-free", { size: bytes(gap.size) })}</view>
      <Button
        primary
        label={t("disks-editor-new-partition-button")}
        onClick={() => create(gap, removable ? "exfat" : "ext4")}
      />
    </view>
  );
}
