import { createEffect, createSignal, feed, post, untrack, type Child } from "@lantharos/adler";
import { Button, Dialog, DialogLayer, t } from "@luft/kontur";
import type { Extension } from "../../../settings/adler/shared/types";
import { preview } from "../store/data.ts";

export interface Roster {
  data: Extension[];
  developer: boolean;
  allowed: boolean;
  add: boolean;
}

export const extensionList = feed<Roster | { error: string; data?: undefined }>("schelf.extensions");
export const extensionStatus = () => {
  const result = extensionList();
  return result && ("error" in result ? result.error : "");
};
export const [dialog, setDialog] = createSignal<(() => Child) | null>(null);
export const close = () => setDialog(null);
type Result = { Ok: unknown } | { Err: string };
const result = feed<[number, Result]>("schelf.extension-result");
let serial = 0;
const pending = new Map<number, (result: Result) => void>();
export function ExtensionDialog() {
  createEffect(() => {
    const response = result();
    if (!response) return;
    const [token, reply] = response;
    untrack(() => pending.get(token)?.(reply));
    pending.delete(token);
  });
  return <DialogLayer current={dialog} />;
}
export function run<T = unknown>(op: string, data: unknown, done?: (value: T) => void, finish?: () => void) {
  if (preview() && op !== "page") return;
  const token = ++serial;
  pending.set(token, (reply) => {
    finish?.();
    if ("Ok" in reply) done?.(reply.Ok as T);
    else
      setDialog(() => () => (
        <Dialog title={t("settings-change-failed")} onClose={close}>
          <view class="text-body text-muted">{reply.Err}</view>
        </Dialog>
      ));
  });
  post("schelf.extensions", { token, op, data });
}

export function confirm(title: string, text: string, label: string, op: string, data: unknown, done?: () => void) {
  setDialog(() => () => {
    const [busy, setBusy] = createSignal(false);
    const apply = () => {
      const owner = dialog();
      setBusy(true);
      run(
        op,
        data,
        () => {
          if (owner === dialog()) close();
          done?.();
        },
        () => setBusy(false),
      );
    };
    return (
      <Dialog title={title} onClose={close} actions={<Button label={label} primary destructive busy={busy} onClick={apply} />}>
        <view class="text-body">{text}</view>
      </Dialog>
    );
  });
}
