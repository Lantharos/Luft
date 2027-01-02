import { createMemo, type Child } from "@lantharos/adler";
import { Button, bytes, colors, createTooltip, Icon, IconButton, Select, t } from "@lantharos/kontur";
import { openExact } from "../dialogs/editor/exact.tsx";
import { openSettings } from "../dialogs/editor/settings.tsx";
import { tooBig } from "../editor/clipboard.ts";
import { Committed } from "../editor/committed.tsx";
import { create, format, place, remove, rename, usual } from "../editor/edits.ts";
import { limits } from "../editor/limits.ts";
import { creatable } from "../editor/model.ts";
import { layout, steps } from "../editor/plan.ts";
import { parseSize, unitOf } from "../editor/units.ts";
import { filesystemLabel, FILESYSTEMS, tooLong } from "../format.ts";
import { available, drive } from "../state/drives.ts";
import { notify } from "../state/work.ts";
import { Bar } from "./bar.tsx";
import { Paste, pasteable } from "./paste.tsx";
import { current } from "./pieces.ts";

const KEEP = "keep";
const EMPTY = "";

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

const part = () => current()!.part!;
const largest = () => Math.min(limits()!.largest, limits()!.after - part().offset);
const fixed = () => !limits() || limits()!.smallest >= largest();

function resize(typed: string) {
  const size = parseSize(typed, unitOf(bytes(part().size)));
  if (size !== null) place(part(), part().offset, Math.max(limits()!.smallest, Math.min(largest(), size)));
}

function Size() {
  const range = () =>
    limits() ? t("disks-editor-size-range", { min: bytes(limits()!.smallest), max: bytes(largest()) }) : "";
  const { hover, tooltip } = createTooltip(range);
  const label = t("disks-editor-size");
  const stays = createMemo(fixed);
  return () =>
    stays() ? (
      <view class="grow text-body">{() => bytes(part().size)}</view>
    ) : (
      <view class="grow min-w-0 flex-col" onHover={hover}>
        <Committed label={label} value={() => bytes(part().size)} commit={resize} />
        {tooltip}
      </view>
    );
}

/** Why the partition can’t change as it likes. */
function Notes() {
  const notes = () => limits()?.notes.join(" ") ?? "";
  const { hover, tooltip } = createTooltip(() => notes());
  return () =>
    notes() && (
      <view class="size-8 items-center justify-center" onHover={hover} accessibility={{ role: "image", label: notes() }}>
        <Icon name="info" size={16} color={colors.muted} />
        {tooltip}
      </view>
    );
}

function Contents() {
  const fresh = createMemo(() => part().pending || part().replaced);
  const justCreated = createMemo(() => {
    const last = steps().at(-1);
    return last?.kind === "create" && last.key === part().key;
  });
  return () => (
    <Select
      wide
      label={t("disks-editor-format")}
      current={() => (fresh() ? part().filesystem : KEEP)}
      options={[
        ...(fresh() ? [] : [[KEEP, t("disks-editor-keep")] as const]),
        ...FILESYSTEMS.filter(available).map((each) => {
          const name = filesystemLabel(each);
          return [each, fresh() ? name : t("disks-editor-erase-as", { filesystem: name })] as const;
        }),
        ...(justCreated() ? [[EMPTY, t("disks-editor-no-filesystem")] as const] : []),
      ]}
      choose={(value) => value !== KEEP && format(part(), value)}
    />
  );
}

function Fields() {
  const named = createMemo(() => !part().locked && !!part().filesystem && part().usage === "filesystem");
  const copy = createMemo(() => !!part().source);
  const commit = (typed: string) => {
    const label = typed.trim();
    const problem = tooLong(label, part().filesystem);
    if (problem) notify({ title: problem, icon: "triangle-alert" });
    else rename(part(), label);
  };
  return (
    <view class="grow flex-col gap-2 pl-3.5 pr-2.5 pt-2 pb-3">
      <Line label={t("disks-editor-size")}>
        <Size />
        <view class="shrink-0">
          <Notes />
          <IconButton icon="ruler" label={t("disks-editor-exact.tooltip")} onClick={() => openExact(part())} />
          <IconButton
            icon="sliders-horizontal"
            label={t("disks-editor-settings")}
            onClick={() => openSettings(part())}
          />
          <IconButton icon="trash-2" label={t("disks-editor-delete")} onClick={() => remove(part())} />
        </view>
      </Line>
      {() =>
        !copy() && (
          <Line label={t("disks-editor-format")}>
            <Contents />
          </Line>
        )
      }
      {() =>
        named() && (
          <Line label={t("disks-editor-name")}>
            <Committed
              label={t("disks-editor-name")}
              placeholder={t("disks-untitled")}
              value={() => part().label}
              commit={commit}
            />
          </Line>
        )
      }
    </view>
  );
}

/** The fields of the partition that’s picked. Each change joins the plan. */
export function Edit({ named }: { named: boolean }) {
  const piece = current()!;
  if (piece.part?.system)
    return <view class="px-3.5 pt-2.5 pb-3.5 text-body">{t("disks-editor-note-system-fixed")}</view>;
  if (piece.part) return <Fields />;
  const full = creatable(layout()!, piece);
  if (full) return <view class="px-3.5 pt-2.5 pb-3.5 text-body">{full}</view>;
  return (
    <Bar text={tooBig(piece) ?? (named ? undefined : t("disks-free", { size: bytes(piece.size) }))}>
      <Paste room={piece} />
      <Button primary={!pasteable(piece)} label={t("disks-new-partition")} onClick={() => create(piece, usual(drive()!))} />
    </Bar>
  );
}
