import { createEffect, createSignal, untrack, type Child } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { closeDialogs, ConfirmDialog, Dialog, openDialog, Spinner, t } from "@lantharos/kontur";

interface Reply {
  id: number;
  value: unknown;
  error?: string;
}

const result = feed<Reply>("settings.maintenanceResult");
let serial = 0;

/** Shows the next step of something in place of the one before it. */
export function step(content: () => Child) {
  closeDialogs();
  openDialog(content);
}

/** Work that needs the system’s permission, and says in its dialog when it fails. */
export function task() {
  const [busy, start] = createSignal(false);
  const [error, fail] = createSignal("");
  let pending: { id: number; done: (value: unknown) => void } | null = null;
  createEffect(() => {
    const reply = result();
    if (!pending || reply?.id !== pending.id) return;
    const { done } = pending;
    pending = null;
    start(false);
    post("settings.maintenanceForget", null);
    if (reply.error) fail(reply.error);
    else untrack(() => done(reply.value));
  });
  const run = <T,>(request: unknown, done: (value: T) => void = closeDialogs) => {
    if (busy()) return;
    const id = ++serial;
    pending = { id, done: (value) => done(value as T) };
    fail("");
    start(true);
    post("settings.maintenance", [id, request]);
  };
  /** Closes the dialog, unless something is still going on. */
  const finish = () => {
    if (!busy()) closeDialogs();
  };
  const problem = () => error() && <view class="text-body text-danger">{error()}</view>;
  return { busy, error, fail, run, finish, problem };
}

/** Does something right away, showing a dialog only while it takes and if it fails. */
export function perform<T>(title: string, request: object, done: (value: T) => void = closeDialogs) {
  step(() => {
    const job = task();
    job.run(request, done);
    return (
      <Dialog title={t(title)} onClose={job.finish}>
        {() =>
          job.busy() && (
            <view class="justify-center py-5">
              <Spinner size={24} />
            </view>
          )
        }
        {job.problem}
      </Dialog>
    );
  });
}

interface Question {
  title: string;
  detail: string;
  action: string;
  destructive?: boolean;
}

export function confirm({ title, detail, action, destructive = false }: Question, request: object) {
  step(() => {
    const job = task();
    return (
      <ConfirmDialog
        title={t(title)}
        detail={t(detail)}
        confirm={t(action)}
        destructive={destructive}
        busy={job.busy}
        problem={job.error}
        onConfirm={() => job.run(request)}
        onClose={job.finish}
      />
    );
  });
}

export const restart = () =>
  confirm(
    { title: "settings-restart", detail: "settings-restart-description", action: "settings-protection-restart" },
    { action: "restart" },
  );

export const manageDrives = () => perform("settings-about-manage-drives", { action: "disks" });
