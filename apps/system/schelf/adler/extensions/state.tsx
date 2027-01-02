import { createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { ConfirmDialog, openDialog, showMessage, t } from "@lantharos/kontur";
import type { Extension } from "./types";
import { preview } from "../store/data.ts";

export interface Roster {
  data: Extension[];
  developer: boolean;
  allowed: boolean;
  add: boolean;
}
type Result = { Ok: unknown } | { Err: string };

export const extensionList = feed<Roster | { error: string; data?: undefined }>("schelf.extensions");
export const extensionStatus = () => {
  const list = extensionList();
  return list && ("error" in list ? list.error : "");
};

let watchers = 0;
/** Keeps the list of extensions up to date while what asks for it is open. */
export function watchExtensions() {
  if (!watchers++) post("schelf.extensions", true);
  onCleanup(() => {
    if (!--watchers) post("schelf.extensions", false);
  });
}

const result = feed<[number, Result]>("schelf.extension-result");
const pending = new Map<number, (result: Result) => void>();
let serial = 0;
export function listenToExtensions() {
  createEffect(() => {
    const response = result();
    if (!response) return;
    const [token, reply] = response;
    untrack(() => pending.get(token)?.(reply));
    pending.delete(token);
  });
}

export function run<T = unknown>(op: string, data: unknown, done?: (value: T) => void, finish?: () => void) {
  if (preview() && op !== "page") return;
  const token = ++serial;
  pending.set(token, (reply) => {
    finish?.();
    if ("Ok" in reply) done?.(reply.Ok as T);
    else showMessage(t("settings-change-failed"), reply.Err);
  });
  post("schelf.extensions", { token, op, data });
}

export function confirm(title: string, detail: string, action: string, op: string, data: unknown, done?: () => void) {
  const [busy, wait] = createSignal(false);
  openDialog((close) => (
    <ConfirmDialog
      title={title}
      detail={detail}
      confirm={action}
      busy={busy}
      onClose={close}
      onConfirm={() => {
        wait(true);
        run(
          op,
          data,
          () => {
            close();
            done?.();
          },
          () => wait(false),
        );
      }}
    />
  ));
}
