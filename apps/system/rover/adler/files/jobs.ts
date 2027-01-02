import { after, batch, createSignal, type Accessor } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import {
  cancelJob,
  operate,
  pauseJob,
  resolveConflict,
  type Command,
  type Done,
  type Finished,
  type Operation,
  type Resolution,
} from "../commands.ts";

/** How long work takes before it says how it ended although nobody can undo it, in milliseconds. */
const WORTH_TELLING = 650;

/** Something that was done, and what to offer for it. */
export interface Completed {
  title: string;
  detail?: string;
  /** Whether it can be undone, or done again. */
  offer?: "undo" | "redo";
  finished?: Finished;
}

/** What a command was about: its only file, or how many there were. */
function subject(command: Command) {
  if (!("uris" in command) || !command.uris.length || command.action === "restore") return;
  const [uri] = command.uris;
  if (command.uris.length > 1) return t("rover-status-items", { count: command.uris.length });
  return decodeURIComponent(uri!.slice(uri!.lastIndexOf("/") + 1));
}

function commandTitle(command: Command, original: string) {
  switch (command.action) {
    case "undo":
      return t("rover-history-undone");
    case "redo":
      return t("rover-history-redone");
    case "permissions":
      return t("rover-history-permissions");
    case "file":
    case "folder":
      return t("rover-history-created", { name: command.name });
    case "rename":
      return t("rover-history-renamed", { from: original, to: command.name });
    case "renameMany":
      return t("rover-history-renamed-many", { count: command.entries.length });
    case "restore":
      return t("rover-history-restored", { count: command.uris.length });
    default:
      return t("rover-operation-done", {
        operation: command.action === "transfer" ? (command.cut ? "move" : "copy") : command.action,
      });
  }
}

function finishedTitle({ full, status, phase, opType }: Finished) {
  if (full) return t("rover-operation-failed");
  if (status === "cancelled") return t("rover-operation-cancelled");
  if (phase === "safeToEject") return t("rover-operation-safe-to-eject");
  return t("rover-operation-done", { operation: opType });
}

const noteworthy = ({ full, status, phase, leftOut, duration }: Finished) =>
  !!full || (status !== "failed" && (phase === "safeToEject" || leftOut > 0 || duration >= WORTH_TELLING));

/** What to say about a command that ended, if anything. `original` is what a renamed file was called. */
export function completed(command: Command, done: Done, original: string): Completed | undefined {
  const finished = done.finished && noteworthy(done.finished) ? done.finished : undefined;
  if (!finished && !done.reversible) return;
  return {
    title: finished ? finishedTitle(finished) : commandTitle(command, original),
    detail: done.reversible ? subject(command) : undefined,
    offer: done.reversible ? (command.action === "undo" ? "redo" : "undo") : undefined,
    finished,
  };
}

/** The file being worked on and how far along that is, for work without a transfer. */
interface Step {
  name: string | null;
  fraction: number | null;
}

/** Something being done to files. Several can go on at once. */
export interface Job {
  id: number;
  command: Command;
  transfer: Accessor<Operation | null>;
  step: Accessor<Step | null>;
  /** Whether it has taken long enough to show. */
  slow: Accessor<boolean>;
  cancel(): void;
  pause(on: boolean): void;
  resolve(resolution: Resolution, all: boolean): void;
}

/** The files a command takes away from where they are. */
function taken(command: Command): string[] {
  switch (command.action) {
    case "rename":
      return [command.uri];
    case "renameMany":
      return command.entries.map(([uri]) => uri);
    case "transfer":
      return command.cut ? command.uris : [];
    case "trash":
    case "delete":
    case "restore":
    case "empty":
      return command.uris;
    default:
      return [];
  }
}

let last = 0;

export function createJobs() {
  const [jobs, setJobs] = createSignal<Job[]>([]);

  /** Does what a command says, unless its files are already on their way somewhere. */
  async function start(command: Command) {
    const gone = new Set(jobs().flatMap((job) => taken(job.command)));
    if (taken(command).some((uri) => gone.has(uri))) return;
    const id = ++last;
    const [transfer, report] = createSignal<Operation | null>(null);
    const [step, advance] = createSignal<Step | null>(null);
    const [slow, linger] = createSignal(false);
    const stop = after(250, () => linger(true));
    const job: Job = {
      id,
      command,
      transfer,
      step,
      slow,
      cancel: () => cancelJob(id),
      pause: (on) => pauseJob(id, on),
      resolve: (resolution, all) => resolveConflict(id, resolution, all),
    };
    setJobs([...jobs(), job]);
    const done = await operate(id, command, (news) => {
      if (news.kind === "transfer") report(news.transfer);
      else advance(news);
    });
    batch(() => {
      stop();
      setJobs(jobs().filter((other) => other !== job));
    });
    return done;
  }
  return { jobs, start };
}
