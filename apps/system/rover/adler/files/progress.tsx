import { createEffect, createMemo, createSignal, For } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { bytes, IconButton, localized, Spinner, colors, t, Toast, type ToastMessage } from "@lantharos/kontur";
import type { Command, Completed, Job, Transfer } from "./jobs.ts";
import type { Browser } from "../model.ts";

/** How many jobs show at once. The rest follow as these finish. */
const SHOWN = 4;

function verb(command: Command) {
  switch (command.action) {
    case "transfer":
      return command.cut ? "move" : "copy";
    case "empty":
      return "delete";
    case "restore":
      return "move";
    case "trash":
    case "delete":
    case "compress":
    case "extract":
      return command.action;
  }
}

function Running({ job }: { job: Job }) {
  const { transfer: operation, step } = job;
  const operating = verb(job.command);
  const title = operating ? t("rover-operation-running", { operation: operating }) : t("rover-operation-preparing");
  const paused = createMemo(() => operation()?.status === "Paused");
  const stopped = createMemo(() => operation()?.stoppable === false);
  const canPause = createMemo(() => !!operation() && !stopped());
  const fraction = createMemo(() => {
    const op = operation();
    if (!op) return step()?.[1] ?? null;
    return op.totalBytes || op.itemsProcessed || op.progress ? op.progress : null;
  });
  const determinate = createMemo(() => fraction() != null);
  const status = createMemo(() => {
    const op = operation();
    if (!op) return step()?.[0] ?? "";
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
                ? hours().format(Math.ceil(seconds / 3600))
                : seconds >= 60
                  ? minutes().format(Math.ceil(seconds / 60))
                  : secs().format(Math.ceil(seconds));
            return t("rover-operation-bytes-left", { ...value, left });
          }}
        </view>
      </view>
      {() =>
        canPause() && (
          <IconButton
            icon={paused() ? "media-playback-start" : "media-playback-pause"}
            label={t(paused() ? "rover-operation-resume" : "rover-operation-pause")}
            onClick={() => job.pause(!paused())}
          />
        )
      }
      <IconButton icon="x" label={t("ui-dialog-cancel")} disabled={stopped} onClick={job.cancel} />
    </view>
  );
}

const unit = (unit: string) =>
  localized((formats) => new Intl.NumberFormat(formats, { style: "unit", unit, unitDisplay: "short" }));
const secs = unit("second"),
  minutes = unit("minute"),
  hours = unit("hour");
interface Finished extends Pick<Transfer, "status" | "phase" | "opType" | "destinationLabel" | "totalItems"> {
  leftOut: number;
  duration: number;
  full: string | null;
}

export function Progress({ app }: { app: Browser }) {
  const finished = feed<[number, Finished]>("operation.finished");
  const [notice, show] = createSignal<{
    title: string;
    job?: number;
    transfer?: Finished;
    action?: Completed;
  } | null>(null);
  createEffect(() => {
    const [job, op] = finished() ?? [];
    if (!op || (!op.full && op.status === "Failed")) return;
    if (op.phase !== "SafeToEject" && !op.leftOut && !op.full && op.duration < 650) return;
    const title = op.full
      ? t("rover-operation-failed")
      : op.status === "Cancelled"
        ? t("rover-operation-cancelled")
        : op.phase === "SafeToEject"
          ? t("rover-operation-safe-to-eject")
          : t("rover-operation-done", { operation: op.opType.toLowerCase() });
    show({ job, transfer: op, title });
  });
  createEffect(() => {
    const action = app.completed();
    show((current) => {
      if (!action) return current?.action ? null : current;
      return current?.job === action.job ? { ...current, action } : { title: action.title, action };
    });
  });
  createEffect(() => {
    const said = app.said();
    show(said && !said.busy ? said : null);
  });
  const slow = createMemo(() => app.jobs().filter((job) => job.slow()));
  const telling = () => {
    const said = app.said();
    return (
      said?.busy && (
        <view class="items-center gap-3 px-4 py-3">
          <Spinner />
          <view class="text-body truncate">{said.title}</view>
        </view>
      )
    );
  };
  const working = () => (
    <>
      <For each={() => slow().slice(0, SHOWN)} by={(job) => job.id}>
        {(job) => <Running job={job()} />}
      </For>
      {telling}
    </>
  );
  const active = createMemo(() => slow().length > 0 || !!app.said()?.busy);
  const activity = createMemo(() => (active() ? working : null));
  const current = createMemo<ToastMessage | null>(() => {
    const message = notice();
    if (!message) return null;
    const { title, transfer: op, action } = message;
    const detail = op?.leftOut
      ? t("rover-operation-left-out", { count: op.leftOut })
      : op?.full || op?.phase === "SafeToEject"
        ? (op.destinationLabel ?? undefined)
        : op?.status === "Completed" && op.totalItems
          ? t("rover-status-items", { count: op.totalItems })
          : action?.detail;
    const actions: ToastMessage["actions"] = [];
    if (action) {
      actions.push({
        label: t(action.redo ? "rover-history-redo" : "rover-history-undo"),
        icon: action.redo ? "redo-2" : "undo-2",
        onClick: action.redo ? app.redo : app.undo,
      });
    }
    if (op?.full) actions.push({ label: t("rover-free-up-space"), onClick: () => post("rover.space", op.full) });
    return {
      title,
      detail,
      actions,
      icon: op?.leftOut || (op && op.status !== "Completed") ? "info" : undefined,
      timeout: op?.full || op?.leftOut ? 20000 : op?.phase === "SafeToEject" ? 8000 : action ? 6000 : 2500,
    };
  });
  return <Toast message={current} onDismiss={() => show(null)} activity={activity} />;
}
