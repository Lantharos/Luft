import { createEffect, createSignal, feed, post, untrack, type Child } from "@lantharos/adler";
import { Button, Dialog, t } from "@luft/porcelain";
import type { Browser, Entry } from "../model.ts";

export interface Item {
  label: string;
  icon: string;
  run: () => void;
}
type Panel = (app: Browser) => Child;
interface Response {
  id: number;
  data: unknown;
  error?: string;
}
const response = feed<Response | null>("rover.connection");
export const folders = feed<string[]>("rover.vaultFolders");
export const [panel, change] = createSignal<Panel | null>(null);
let serial = 0;

export function show(render: Panel) {
  change(() => render);
}
export function close() {
  change(null);
}
export const item = (key: string, icon: string, run: () => void): Item => ({ label: t(key), icon, run });
export function uri(path: string) {
  return "file://" + path.split("/").map(encodeURIComponent).join("/");
}
export function path(entry: Pick<Entry, "uri">) {
  if (!entry.uri.startsWith("file:///")) return "";
  try {
    return decodeURIComponent(entry.uri.slice(7));
  } catch {
    return "";
  }
}

export function task(channel: "vault" | "cloud") {
  const [busy, start] = createSignal(false);
  const [error, fail] = createSignal("");
  let pending: { id: number; done: (data: unknown) => void } | null = null;
  createEffect(() => {
    const latest = response();
    if (!pending || latest?.id !== pending.id) return;
    const { done } = pending;
    pending = null;
    start(false);
    post("rover.forget", null);
    if (latest.error) fail(latest.error);
    else untrack(() => done(latest.data));
  });
  const run = <T,>(request: unknown, done: (data: T) => void) => {
    if (busy()) return;
    const id = ++serial;
    pending = { id, done: (data) => done(data as T) };
    fail("");
    start(true);
    post("rover." + channel, [id, request]);
  };
  const finish = () => {
    if (!busy()) close();
  };
  return { busy, error, fail, run, finish };
}

export function Message({ text }: { text: () => string }) {
  return () => text() && <view class="text-sm text-muted">{text}</view>;
}

export function cloudAction(title: string, request: unknown, success: (data: string) => void, confirm?: string) {
  show((app) => {
    const job = task("cloud");
    const launch = () =>
      job.run<string>(request, (data) => {
        success(data);
        close();
        app.reload();
      });
    if (!confirm) launch();
    return (
      <Dialog
        title={title}
        onClose={job.finish}
        actions={
          <>
            <Button onClick={job.finish} disabled={job.busy} label={t("ui-dialog-cancel")} />
            <Button primary label={confirm ?? t("rover-cloud-try-again")} busy={job.busy} onClick={launch} />
          </>
        }
      >
        <Message text={job.error} />
      </Dialog>
    );
  });
}
