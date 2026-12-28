import { createMemo, createSignal, feed, post } from "@lantharos/adler";
import { Button, Dialog, Icon, Spinner, Switch, colors, t } from "@luft/porcelain";
import type { Browser } from "../model.ts";

interface ConflictItem {
  name: string;
  path: string;
  isDir: boolean;
  modified: number | null;
  size: number;
}
interface Transfer {
  opType: "Move" | "Copy" | "Compress" | "Extract";
  phase: string;
  status: string;
  destinationLabel: string | null;
  destinationIsRemovable: boolean;
  stoppable: boolean;
  currentFile: string | null;
  progress: number;
  itemsProcessed: number;
  totalItems: number;
  bytesProcessed: number;
  totalBytes: number;
  conflict: { source: ConflictItem; target: ConflictItem } | null;
}
const operation = feed<Transfer | null>("operation.transfer");
const progress = feed<[string | null, number | null]>("operation.progress");
const units = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte", "petabyte"].map(
  (unit) => new Intl.NumberFormat(undefined, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 1 }),
);
function bytes(value: number) {
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    unit++;
    value /= 1000;
  }
  return units[unit]!.format(value);
}

function Details({ entry, heading }: { entry: ConflictItem; heading: string }) {
  const folder = entry.path.split("/").at(-2) || "/";
  return (
    <view class="items-center gap-3">
      <Icon name={entry.isDir ? "folder" : "text-x-generic"} size={32} color={colors.muted} />
      <view class="grow min-w-0 flex-col gap-1">
        <view class="font-semibold text-sm truncate">{heading}</view>
        <view class="text-muted text-[13px] truncate">{t("rover-conflict-in", { folder })}</view>
      </view>
      <view class="flex-col gap-1 items-end">
        {!entry.isDir && <view class="text-sm">{bytes(entry.size)}</view>}
        <view class="text-muted text-[13px]">
          {entry.modified ? new Date(entry.modified * 1000).toLocaleString() : t("rover-conflict-modified-unknown")}
        </view>
      </view>
    </view>
  );
}

function Conflict({ app, op }: { app: Browser; op: Transfer }) {
  const { source, target } = op.conflict!;
  const merge = source.isDir && target.isDir;
  const [apply, toggle] = createSignal(false);
  const resolve = (action: "merge" | "replace" | "skip" | "keepBoth") => post("operation.resolve", [action, apply()]);
  return (
    <Dialog
      width={525}
      title={t("rover-conflict-title", { kind: merge ? "folder" : "item", name: target.name })}
      onClose={app.cancel}
      actions={
        <>
          <Button label={t("rover-conflict-stop")} onClick={app.cancel} />
          <view class="grow" />
          <Button label={t("rover-conflict-skip")} onClick={() => resolve("skip")} />
          <Button label={t("rover-conflict-keep-both")} onClick={() => resolve("keepBoth")} />
          <Button
            label={t(merge ? "rover-conflict-merge" : "rover-conflict-replace")}
            primary={merge}
            destructive={!merge}
            onClick={() => resolve(merge ? "merge" : "replace")}
          />
        </>
      }
    >
      <view class="text-sm text-muted">
        {t(merge ? "rover-conflict-merge-description" : "rover-conflict-replace-description")}
      </view>
      <Details entry={target} heading={t("rover-conflict-existing")} />
      <Details entry={source} heading={t(op.opType === "Move" ? "rover-conflict-moving" : "rover-conflict-copying")} />
      <view class="items-center gap-3">
        <Switch label={t("rover-conflict-apply-to-all")} checked={apply} onChange={toggle} />
        <view class="text-sm">{t("rover-conflict-apply-to-all")}</view>
      </view>
    </Dialog>
  );
}

function Running({ app }: { app: Browser }) {
  const job = app.busy()!;
  const label =
    job.action === "transfer"
      ? job.cut
        ? "move"
        : "copy"
      : job.action === "empty"
        ? "delete"
        : job.action === "restore"
          ? "move"
          : job.action;
  const title = ["file", "folder", "rename", "permissions", "renameMany", "undo", "redo"].includes(label)
    ? t("rover-operation-preparing")
    : t("rover-operation-running", { operation: label });
  const paused = createMemo(() => operation()?.status === "Paused");
  const stopped = () => operation()?.stoppable === false;
  const fraction = createMemo(() => {
    const op = operation();
    if (!op) return progress()?.[1] ?? null;
    return op.totalBytes || op.itemsProcessed || op.progress ? op.progress : null;
  });
  const status = createMemo(() => {
    const op = operation();
    if (!op) return progress()?.[0] ?? "";
    if (op.phase === "Finalizing")
      return t(op.destinationIsRemovable ? "rover-operation-finalizing-unplug" : "rover-operation-finalizing");
    if (op.phase === "Preparing") return t("rover-operation-preparing");
    return op.currentFile || op.destinationLabel || "";
  });
  return (
    <Dialog
      title={title}
      onClose={() => {
        if (!stopped()) app.cancel();
      }}
      actions={
        <>
          {() =>
            !!operation() &&
            !stopped() && (
              <Button
                label={t(paused() ? "rover-operation-resume" : "rover-operation-pause")}
                onClick={() => post("operation.pause", !paused())}
              />
            )
          }
          <Button label={t("rover-cancel")} disabled={stopped} onClick={app.cancel} />
        </>
      }
    >
      <view class="flex-col gap-2">
        <view class="items-center gap-3">
          {() => fraction() == null && <Spinner />}
          <view class="text-sm text-text grow min-w-0 truncate">{status}</view>
          <view class="text-sm text-muted">
            {() => (fraction() != null ? t("rover-operation-percent", { percent: Math.round(fraction()! * 100) }) : "")}
          </view>
        </view>
        {() =>
          fraction() != null && (
            <view class="h-1.5 rounded-full bg-selected">
              <view
                class="rounded-full"
                style={() => ({ width: `${(fraction() ?? 0) * 100}%`, background: paused() ? colors.muted : colors.accent })}
              />
            </view>
          )
        }
        {() => {
          const op = operation();
          if (!op) return;
          return (
            <view class="text-[13px] text-muted">
              {op.totalBytes
                ? t("rover-operation-bytes", { done: bytes(op.bytesProcessed), total: bytes(op.totalBytes) })
                : t("rover-operation-items", { done: op.itemsProcessed, count: op.totalItems })}
            </view>
          );
        }}
      </view>
    </Dialog>
  );
}

export function Progress({ app }: { app: Browser }) {
  const conflict = createMemo(() => (operation()?.conflict ? operation() : null));
  return () => (conflict() ? <Conflict app={app} op={conflict()!} /> : <Running app={app} />);
}
