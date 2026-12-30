import { createEffect, createSignal, feed, post, untrack, type Child } from "@lantharos/adler";
import { Button, Dialog, Spinner, t } from "@luft/kontur";
import { setDialog } from "../sections/shared";

const result = feed<{ id: number; value: unknown; error?: string }>("settings.maintenanceResult");
let serial = 0;
export const close = () => setDialog(null);
export const openDialog = (body: () => Child) => setDialog(() => () => untrack(body));

export function task() {
  const [busy, start] = createSignal(false);
  const [error, fail] = createSignal("");
  let pending: { id: number; done: (data: unknown) => void } | null = null;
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
  const run = <T,>(request: unknown, done: (data: T) => void = close) => {
    if (busy()) return;
    const id = ++serial;
    pending = { id, done: (data) => done(data as T) };
    fail("");
    start(true);
    post("settings.maintenance", [id, request]);
  };
  const finish = () => {
    if (!busy()) close();
  };
  const message = () => error() && <view class="text-body text-muted">{error}</view>;
  return { busy, fail, run, finish, message };
}

export function perform<T>(title: string, request: object, done: (value: T) => void = close) {
  openDialog(() => {
    const job = task();
    job.run(request, done);
    return (
      <Dialog title={t(title)} onClose={job.finish}>
        {() => job.busy() && <Spinner />}
        {job.message}
      </Dialog>
    );
  });
}

export function confirm(title: string, detail: string, label: string, request: object, done: () => void = close) {
  openDialog(() => {
    const job = task();
    return (
      <Dialog
        title={t(title)}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-about-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button label={t(label)} primary busy={job.busy} onClick={() => job.run(request, done)} />
          </>
        }
      >
        <view class="text-body text-muted">{t(detail)}</view>
        {job.message}
      </Dialog>
    );
  });
}
