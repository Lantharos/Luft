import { after, batch, createEffect, createSignal, untrack, type Accessor } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { t } from "@lantharos/kontur";

export type Command =
  | { action: "renameMany"; entries: [string, string][] }
  | { action: "undo" | "redo" }
  | { action: "permissions"; uri: string; identity: string; mode: number }
  | { action: "compress"; uris: string[]; name: string; zip: boolean }
  | { action: "extract"; uris: string[] }
  | { action: "folder" | "file"; name: string }
  | { action: "rename"; original: string; name: string; uri: string }
  | { action: "transfer"; cut: boolean; uris: string[]; destination?: string; clipboard?: boolean }
  | { action: "trash" | "delete" | "restore" | "empty"; uris: string[] };

/** Something that was done, and what to offer for it: undoing it, or redoing it. */
export type Completed = { job: number; title: string; detail?: string; redo: boolean };

/** What a command was about: its only file, or how many there were. */
export function subject(command: Command) {
  if (!("uris" in command) || !command.uris.length || command.action === "restore") return;
  const [uri] = command.uris;
  if (command.uris.length > 1) return t("rover-status-items", { count: command.uris.length });
  return decodeURIComponent(uri!.slice(uri!.lastIndexOf("/") + 1));
}

export function completedTitle(command: Command) {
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
      return t("rover-history-renamed", { from: command.original, to: command.name });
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

export interface ConflictItem {
  name: string;
  path: string;
  isDir: boolean;
  mimeType: string | null;
  modified: number | null;
  size: number;
}

export interface Transfer {
  opType: "Move" | "Copy" | "Compress" | "Extract" | "Trash" | "Delete";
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

/** The file being worked on and how far along that is, for work without a transfer. */
type Step = [name: string | null, fraction: number | null];

export type Resolution = "merge" | "replace" | "skip" | "keepBoth";

/** Something being done to files. Several can go on at once. */
export interface Job {
  id: number;
  command: Command;
  transfer: Accessor<Transfer | null>;
  step: Accessor<Step | null>;
  /** Whether it has taken long enough to show. */
  slow: Accessor<boolean>;
  cancel(): void;
  pause(on: boolean): void;
  resolve(resolution: Resolution, all: boolean): void;
}

type Settle = (made: string[], error: string | null, reversible: boolean, job: number) => void;

interface Running extends Job {
  report(transfer: Transfer): void;
  advance(step: Step): void;
  settle: Settle;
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

export function createJobs() {
  const [jobs, setJobs] = createSignal<Running[]>([]);
  let last = 0;
  const following = <T extends unknown[]>(topic: string, tell: (job: Running, ...news: T) => void) => {
    const news = feed<[number, ...T]>(topic);
    createEffect(() => {
      const [id, ...rest] = news() ?? [];
      const job = running.get(id!);
      if (job) untrack(() => tell(job, ...(rest as unknown as T)));
    });
  };
  const running = new Map<number, Running>();
  following<[Transfer]>("operation.transfer", (job, transfer) => job.report(transfer));
  following<Step>("operation.step", (job, ...step) => job.advance(step));
  following<[made: string[], error: string | null, reversible: boolean]>("operation.done", (job, ...result) => {
    running.delete(job.id);
    batch(() => {
      setJobs([...running.values()]);
      job.settle(...result, job.id);
    });
  });

  /** Starts a command, unless its files are already on their way somewhere. */
  function start(command: Command, settle: Settle) {
    const gone = new Set([...running.values()].flatMap((job) => taken(job.command)));
    if (taken(command).some((uri) => gone.has(uri))) return;
    const id = ++last;
    const [transfer, report] = createSignal<Transfer | null>(null);
    const [step, advance] = createSignal<Step | null>(null);
    const [slow, linger] = createSignal(false);
    const stop = after(250, () => linger(true));
    running.set(id, {
      id,
      command,
      transfer,
      step,
      slow,
      report,
      advance,
      settle(...result) {
        stop();
        settle(...result);
      },
      cancel: () => post("operation.cancel", id),
      pause: (on) => post("operation.pause", [id, on]),
      resolve: (resolution, all) => post("operation.resolve", [id, resolution, all]),
    });
    setJobs([...running.values()]);
    post("operation", [id, command]);
  }
  return { jobs: jobs as Accessor<Job[]>, start };
}
