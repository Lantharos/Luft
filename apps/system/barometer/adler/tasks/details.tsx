import { createMemo, createResource } from "@lantharos/adler";
import {
  AppIcon,
  Button,
  Dialog,
  duration,
  Failure,
  FigureTile,
  Loading,
  localized,
  openDialog,
  type PlainMessageId,
  t,
  Tiles,
} from "@lantharos/kontur";
import { details, type Details } from "../commands.ts";
import { count, memory, processorTime, rate } from "../format.ts";
import { entryOf, owners, processOf } from "../monitor/tasks.ts";
import { Facts, type Fact } from "../resources/parts/facts.tsx";
import { end, type Task } from "./actions.tsx";
import { processorUse } from "./columns.ts";

const date = localized((formats) => new Intl.DateTimeFormat(formats, { dateStyle: "medium", timeStyle: "short" }));
const states: Partial<Record<string, PlainMessageId>> = {
  R: "barometer-details-state-running",
  S: "barometer-details-state-sleeping",
  D: "barometer-details-state-waiting",
  T: "barometer-details-state-paused",
  t: "barometer-details-state-traced",
  Z: "barometer-details-state-zombie",
  I: "barometer-details-state-idle",
};

const amount = (value: number | null, format: (value: number) => string) => value !== null && format(value);

function factsOf(details: Details): Fact[] {
  const { started, parent, ppid, state } = details;
  return [
    [t("barometer-details-program"), details.executable],
    [t("barometer-details-command-line"), details.arguments.join(" ")],
    [t("barometer-details-folder"), details.directory],
    [t("barometer-column-user"), details.user],
    [
      t("barometer-column-started"),
      t("barometer-details-started", {
        date: date().format(started * 1000),
        duration: duration(Date.now() / 1000 - started),
      }),
    ],
    [
      t("barometer-details-parent"),
      parent ? t("barometer-details-parent-named", { name: parent, pid: String(ppid) }) : String(ppid),
    ],
    [t("barometer-column-state"), states[state] ? t(states[state]) : state],
    [t("barometer-column-threads"), count(details.threads)],
    [t("barometer-priority-niceness"), String(details.nice)],
    [t("barometer-details-open-files"), amount(details.openFiles, count)],
    [t("barometer-details-runs-in"), details.container],
    [t("barometer-details-cgroup"), details.cgroup],
    [t("barometer-details-resident"), amount(details.resident, memory)],
    [t("barometer-details-private"), amount(details.anonymous, memory)],
    [t("barometer-details-mapped"), amount(details.fileBacked, memory)],
    [t("barometer-details-shared"), amount(details.shared, memory)],
    [t("barometer-details-swapped"), !!details.swap && memory(details.swap)],
    [t("barometer-details-address-space"), amount(details.virtualSize, memory)],
    [t("barometer-details-switches"), amount(details.switches, count)],
    [t("barometer-details-oom"), amount(details.oomScore, String)],
  ];
}

/** What an app or a process uses right now. */
function Usage({ pid, task: { target } }: Opened) {
  const process = () => processOf(pid);
  const now = () => (target.app === undefined ? process() : entryOf(target.app));
  const runs = createMemo(() => !!now());
  return () =>
    runs() && (
      <Tiles fill columns={4} narrowest={118}>
        <FigureTile label={t("barometer-details-cpu")} value={() => processorUse(now()?.cpu ?? 0)} />
        <FigureTile label={t("barometer-details-memory")} value={() => memory(now()?.memory ?? 0)} />
        <FigureTile label={t("barometer-details-disk")} value={() => rate((now()?.read ?? 0) + (now()?.write ?? 0))} />
        {"processes" in target && (
          <FigureTile
            label={t("barometer-column-time")}
            value={() => processorTime((process()?.userTime ?? 0) + (process()?.systemTime ?? 0))}
          />
        )}
      </Tiles>
    );
}

export interface Opened {
  pid: number;
  task: Task;
  /** The app it belongs to, by its key. */
  app: string | null;
}

function ProcessDetails({ pid, task, app, onClose }: Opened & { onClose: () => void }) {
  const known = createResource(() => pid, details);
  const ofApp = "app" in task.target;
  const owner = () => (app === null ? undefined : (entryOf(app) ?? owners().get(app)));
  return (
    <Dialog
      title={task.name}
      size="large"
      onClose={onClose}
      actions={
        <Button
          destructive
          label={t(ofApp ? "barometer-end-app" : "barometer-end-process")}
          onClick={() => {
            void end(task);
            onClose();
          }}
        />
      }
    >
      <view class="items-center gap-3">
        <AppIcon src={() => owner()?.icon} size={40} />
        <view class="flex-col min-w-0">
          <view class="text-label font-medium truncate">{() => owner()?.name ?? task.name}</view>
          <view class="text-body text-muted tabular-nums">{t("barometer-details-process", { pid: String(pid) })}</view>
        </view>
      </view>
      <Usage pid={pid} task={task} app={app} />
      {() => {
        const failed = known.error();
        if (failed) return <Failure title={failed.message} onRetry={known.reload} />;
        return known() ? <Facts facts={factsOf(known()!)} /> : <Loading label={task.name} />;
      }}
    </Dialog>
  );
}

export const openDetails = (opened: Opened) => openDialog((close) => <ProcessDetails {...opened} onClose={close} />);
