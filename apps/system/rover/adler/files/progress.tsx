import { createEffect, createMemo, createSignal, feed, post } from "@lantharos/adler";
import {
  bytes,
  Button,
  Dialog,
  Icon,
  IconButton,
  Spinner,
  Switch,
  colors,
  t,
  formats,
  Toast,
  type ToastMessage,
} from "@luft/kontur";
import type { Command, Completed } from "./state.ts";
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
  startedAt: number;
  conflict: { source: ConflictItem; target: ConflictItem } | null;
}
const operation = feed<Transfer | null>("operation.transfer");
const progress = feed<[string | null, number | null]>("operation.progress");
function Details({ entry, heading }: { entry: ConflictItem; heading: string }) {
  const folder = entry.path.split("/").at(-2) || "/";
  return (
    <view class="items-center gap-3">
      <Icon name={entry.isDir ? "folder" : "text-x-generic"} size={32} color={colors.muted} />
      <view class="grow min-w-0 flex-col gap-1">
        <view class="font-semibold text-body truncate">{heading}</view>
        <view class="text-muted text-caption truncate">{t("rover-conflict-in", { folder })}</view>
      </view>
      <view class="flex-col gap-1 items-end">
        {!entry.isDir && <view class="text-body">{bytes(entry.size)}</view>}
        <view class="text-muted text-caption">
          {entry.modified
            ? new Date(entry.modified * 1000).toLocaleString(formats)
            : t("rover-conflict-modified-unknown")}
        </view>
      </view>
    </view>
  );
}

export const conflict = createMemo(() => (operation()?.conflict ? operation() : null));
export function Conflict({ app, op }: { app: Browser; op: Transfer }) {
  const { source, target } = op.conflict!;
  const merge = source.isDir && target.isDir;
  const [apply, toggle] = createSignal(false);
  const resolve = (action: "merge" | "replace" | "skip" | "keepBoth") => post("operation.resolve", [action, apply()]);
  return (
    <Dialog
      size="medium"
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
            primary
            destructive={!merge}
            onClick={() => resolve(merge ? "merge" : "replace")}
          />
        </>
      }
    >
      <view class="text-body text-muted">
        {t(merge ? "rover-conflict-merge-description" : "rover-conflict-replace-description")}
      </view>
      <Details entry={target} heading={t("rover-conflict-existing")} />
      <Details entry={source} heading={t(op.opType === "Move" ? "rover-conflict-moving" : "rover-conflict-copying")} />
      <view class="items-center gap-3">
        <Switch label={t("rover-conflict-apply-to-all")} checked={apply} onChange={toggle} />
        <view class="text-body">{t("rover-conflict-apply-to-all")}</view>
      </view>
    </Dialog>
  );
}

function Running({ app, job }: { app: Browser; job: Command }) {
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
  const stopped = createMemo(() => operation()?.stoppable === false);
  const canPause = createMemo(() => !!operation() && !stopped());
  const fraction = createMemo(() => {
    const op = operation();
    if (!op) return progress()?.[1] ?? null;
    return op.totalBytes || op.itemsProcessed || op.progress ? op.progress : null;
  });
  const determinate = createMemo(() => fraction() != null);
  const status = createMemo(() => {
    const op = operation();
    if (!op) return progress()?.[0] ?? "";
    if (op.phase === "Finalizing")
      return t(op.destinationIsRemovable ? "rover-operation-finalizing-unplug" : "rover-operation-finalizing");
    if (op.phase === "Preparing") return t("rover-operation-preparing");
    return op.currentFile?.split("/").at(-1) || op.destinationLabel || "";
  });
  return (
    <view class="w-full min-w-0 items-center pl-4 pr-2 py-3 gap-2">
      {() => !determinate() && <Spinner />}
      <view class="grow min-w-0 flex-col gap-1.5">
        <view class="items-center gap-3">
          <view class="text-body font-semibold shrink-0">{title}</view>
          <view class="text-caption grow min-w-0 truncate" style={{ color: colors.soft }}>
            {status}
          </view>
          <view class="text-caption shrink-0 tabular-nums">
            {() => (fraction() != null ? t("rover-operation-percent", { percent: Math.round(fraction()! * 100) }) : "")}
          </view>
        </view>
        {() =>
          determinate() && (
            <view class="h-1 rounded-full bg-selected">
              <view
                class="rounded-full"
                style={() => ({
                  width: `${(fraction() ?? 0) * 100}%`,
                  background: paused() ? colors.muted : colors.accent,
                })}
              />
            </view>
          )
        }
        <view class="text-caption truncate tabular-nums" style={{ color: colors.soft }}>
          {() => {
            const op = operation();
            if (!op || op.phase === "Finalizing") return "";
            if (!op.totalBytes) return t("rover-operation-items", { done: op.itemsProcessed, count: op.totalItems });
            const amount = { done: bytes(op.bytesProcessed), total: bytes(op.totalBytes) };
            if (op.status !== "InProgress" || !op.bytesProcessed) return t("rover-operation-bytes", amount);
            const rate = op.bytesProcessed / Math.max(0.75, (Date.now() - op.startedAt) / 1000);
            const seconds = (op.totalBytes - op.bytesProcessed) / rate;
            const value = { ...amount, rate: bytes(rate) };
            if (seconds < 1) return t("rover-operation-bytes-rate", value);
            const left =
              seconds >= 3600
                ? hours.format(Math.ceil(seconds / 3600))
                : seconds >= 60
                  ? minutes.format(Math.ceil(seconds / 60))
                  : secs.format(Math.ceil(seconds));
            return t("rover-operation-bytes-left", { ...value, left });
          }}
        </view>
      </view>
      {() =>
        canPause() && (
          <IconButton
            icon={paused() ? "media-playback-start" : "media-playback-pause"}
            label={t(paused() ? "rover-operation-resume" : "rover-operation-pause")}
            onClick={() => post("operation.pause", !paused())}
          />
        )
      }
      <IconButton icon="x" label={t("ui-dialog-cancel")} disabled={stopped} onClick={app.cancel} />
    </view>
  );
}

const unit = (unit: string) => new Intl.NumberFormat(formats, { style: "unit", unit, unitDisplay: "short" });
const secs = unit("second"),
  minutes = unit("minute"),
  hours = unit("hour");
interface Finished extends Pick<Transfer, "status" | "phase" | "opType" | "destinationLabel" | "totalItems"> {
  leftOut: number;
  duration: number;
  full: string | null;
}

export function Progress({ app }: { app: Browser }) {
  const finished = feed<Finished>("operation.finished");
  const [notice, show] = createSignal<{ title: string; transfer?: Finished; action?: Completed } | null>(null);
  createEffect(() => {
    const op = finished();
    if (!op || (!op.full && op.status === "Failed")) return;
    if (op.phase !== "SafeToEject" && !op.leftOut && !op.full && op.duration < 650) return;
    const title = op.full
      ? t("rover-operation-failed")
      : op.status === "Cancelled"
        ? t("rover-operation-cancelled")
        : op.phase === "SafeToEject"
          ? t("rover-operation-safe-to-eject")
          : t("rover-operation-done", { operation: op.opType.toLowerCase() });
    show({ transfer: op, title });
  });
  createEffect(() => {
    const action = app.completed();
    if (action) show((current) => ({ title: action.title, ...current, action }));
  });
  createEffect(() => {
    if (app.busy()) show(null);
  });
  const current = createMemo<ToastMessage | null>(() => {
    const job = app.busy();
    if (job) return app.pending() && !conflict() ? { activity: () => <Running app={app} job={job} /> } : null;
    const message = notice();
    if (!message) return null;
    const { transfer: op, action } = message;
    const detail = op?.leftOut
      ? t("rover-operation-left-out", { count: op.leftOut })
      : op?.full || op?.phase === "SafeToEject"
        ? (op.destinationLabel ?? undefined)
        : op?.status === "Completed" && op.totalItems
          ? t("rover-status-items", { count: op.totalItems })
          : undefined;
    const actions = [];
    if (action) {
      actions.push({
        label: t(action.redo ? "rover-history-redo" : "rover-history-undo"),
        icon: action.redo ? "redo-2" : "undo-2",
        run: action.redo ? app.redo : app.undo,
      });
    }
    if (op?.full) actions.push({ label: t("rover-free-up-space"), run: () => post("rover.space", op.full) });
    return {
      title: message.title,
      detail,
      actions,
      icon: op?.leftOut || (op && op.status !== "Completed") ? "info" : undefined,
      timeout: op?.full || op?.leftOut ? 20000 : op?.phase === "SafeToEject" ? 8000 : action ? 6000 : 2500,
    };
  });
  return <Toast current={current} dismiss={() => show(null)} />;
}
