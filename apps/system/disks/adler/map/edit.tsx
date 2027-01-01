import { createEffect, createSignal, untrack, type Child } from "@lantharos/adler";
import { Button, bytes, focused, IconButton, Select, t, TextField } from "@luft/kontur";
import { create, format, place, remove, rename } from "../editor/edits.ts";
import { limits } from "../editor/limits.ts";
import { parseSize, unitOf } from "../editor/units.ts";
import { filesystemLabel } from "../format.ts";
import { drive } from "../state/drives.ts";
import type { Filesystem } from "../state/types.ts";
import { Bar } from "./look.tsx";
import { current } from "./pieces.ts";

const KEEP = "keep";
const FILESYSTEMS: Filesystem[] = ["ext4", "btrfs", "exfat", "ntfs", "vfat"];

function Line({ label, children }: { label: string; children: Child }) {
  return (
    <view class="items-center gap-2" style={{ minHeight: 36 }}>
      <view class="shrink-0 text-body text-muted" style={{ width: 64 }}>
        {label}
      </view>
      {children}
    </view>
  );
}

/** A field that applies what was typed on Enter or once it’s left. */
function Committed({ label, value, commit, placeholder }: { label: string; value: () => string; commit: (text: string) => void; placeholder?: string }) {
  const id = Symbol(label);
  const [text, write] = createSignal(untrack(value));
  const done = () => {
    const typed = untrack(text);
    if (typed !== untrack(value)) commit(typed);
    write(untrack(value));
  };
  createEffect(() => write(value()));
  let inside = false;
  createEffect(() => {
    const now = focused() === id;
    if (inside && !now) done();
    inside = now;
  });
  return <TextField id={id} selectAll label={label} placeholder={placeholder} value={text} onChange={write} onSubmit={done} />;
}

const part = () => current()!.part!;

function Fields() {
  const shown = untrack(part);
  const fresh = () => part().pending || part().replaced;
  const resize = (typed: string) => {
    const size = parseSize(typed, unitOf(bytes(part().size)));
    const { smallest, largest, after } = limits()!;
    if (size !== null)
      place(part(), part().offset, Math.max(smallest, Math.min(largest, after - part().offset, size)));
  };
  return (
    <view class="grow flex-col gap-2 pl-3.5 pr-2.5 pt-2 pb-3">
      <Line label={t("disks-editor-size")}>
        <Committed label={t("disks-editor-size")} value={() => bytes(part().size)} commit={resize} />
        <view class="shrink-0">
          <IconButton icon="sliders-horizontal" label={t("disks-editor-settings")} onClick={() => {}} />
          <IconButton icon="trash-2" label={t("disks-editor-delete")} onClick={() => remove(part())} />
        </view>
      </Line>
      <Line label={t("disks-editor-format")}>
        {() => (
          <Select
            wide
            label={t("disks-editor-format")}
            current={() => (fresh() ? part().filesystem : KEEP)}
            options={[
              ...(fresh() ? [] : [[KEEP, t("disks-editor-keep")] as const]),
              ...FILESYSTEMS.map((each) => {
                const name = filesystemLabel(each);
                return [each, fresh() ? name : t("disks-editor-erase-as", { filesystem: name })] as const;
              }),
            ]}
            choose={(value) => value !== KEEP && format(part(), value)}
          />
        )}
      </Line>
      {shown.locked ? null : (
        <Line label={t("disks-editor-name")}>
          <Committed
            label={t("disks-editor-name")}
            placeholder={t("disks-untitled")}
            value={() => part().label}
            commit={(text) => rename(part(), text.trim())}
          />
        </Line>
      )}
    </view>
  );
}

/** The fields of the partition that’s picked. Each change joins the plan. */
export function Edit({ named }: { named: boolean }) {
  const piece = current()!;
  if (piece.part?.system) return <view class="px-3.5 pt-2.5 pb-3.5 text-body">{t("disks-editor-note-system-fixed")}</view>;
  if (piece.part) return <Fields />;
  return (
    <Bar text={named ? undefined : t("disks-free", { size: bytes(piece.size) })}>
      <Button
        primary
        label={t("disks-editor-new-partition-button")}
        onClick={() => create(piece, drive()!.removable ? "exfat" : "ext4")}
      />
    </Bar>
  );
}
