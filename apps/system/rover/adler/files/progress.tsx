import { createMemo, For } from "@lantharos/adler";
import { bytes, IconButton, localized, Spinner, colors, t, Toast, type ToastMessage } from "@lantharos/kontur";
import { exploreSpace, type Command } from "../commands.ts";
import type { Browser } from "../model.ts";
import type { Job } from "./jobs.ts";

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
  const paused = createMemo(() => operation()?.status === "paused");
  const stopped = createMemo(() => operation()?.stoppable === false);
  const canPause = createMemo(() => !!operation() && !stopped());
  const fraction = createMemo(() => {
    const op = operation();
    if (!op) return step()?.fraction ?? null;
    return op.totalBytes || op.itemsProcessed || op.progress ? op.progress : null;
  });
  const determinate = createMemo(() => fraction() != null);
  const status = createMemo(() => {
    const op = operation();
    if (!op) return step()?.name ?? "";
    if (op.phase === "finalizing")
      return t(op.destinationIsRemovable ? "rover-operation-finalizing-unplug" : "rover-operation-finalizing");
    if (op.phase === "preparing") return t("rover-operation-preparing");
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
            if (!op || op.phase === "finalizing") return "";
            if (!op.totalBytes) return t("rover-operation-items", { done: op.itemsProcessed, count: op.totalItems });
            const amount = { done: bytes(op.bytesProcessed), total: bytes(op.totalBytes) };
            if (op.status !== "inProgress" || !op.bytesProcessed) return t("rover-operation-bytes", amount);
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

export function Progress({ app }: { app: Browser }) {
  const slow = createMemo(() => app.jobs().filter((job) => job.slow()));
  const telling = () =>
    app.busy() && (
      <view class="items-center gap-3 px-4 py-3">
        <Spinner />
        <view class="text-body truncate">{app.busy()}</view>
      </view>
    );
  const working = () => (
    <>
      <For each={() => slow().slice(0, SHOWN)} by={(job) => job.id}>
        {(job) => <Running job={job()} />}
      </For>
      {telling}
    </>
  );
  const active = createMemo(() => slow().length > 0 || !!app.busy());
  const activity = createMemo(() => (active() ? working : null));
  const current = createMemo<ToastMessage | null>(() => {
    const notice = app.notice();
    if (!notice) return null;
    const { title, finished, offer } = notice;
    const ejectable = finished?.phase === "safeToEject";
    const detail = finished?.leftOut
      ? t("rover-operation-left-out", { count: finished.leftOut })
      : finished?.full || ejectable
        ? (finished?.destinationLabel ?? undefined)
        : finished?.status === "completed" && finished.totalItems
          ? t("rover-status-items", { count: finished.totalItems })
          : notice.detail;
    const actions: ToastMessage["actions"] = [];
    if (offer === "redo") actions.push({ label: t("rover-history-redo"), icon: "redo-2", onClick: app.redo });
    if (offer === "undo") actions.push({ label: t("rover-history-undo"), icon: "undo-2", onClick: app.undo });
    const full = finished?.full;
    if (full) actions.push({ label: t("rover-free-up-space"), onClick: () => exploreSpace(full) });
    return {
      title,
      detail,
      actions,
      icon: finished?.leftOut || (finished && finished.status !== "completed") ? "info" : undefined,
      timeout: full || finished?.leftOut ? 20000 : ejectable ? 8000 : offer ? 6000 : 2500,
    };
  });
  return <Toast message={current} onDismiss={() => app.tell(null)} activity={activity} />;
}
