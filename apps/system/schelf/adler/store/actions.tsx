import { locked, Managed } from "../permissions/policy.tsx";
import { permissions as listPermissions, type Access } from "./access.ts";
import { after, batch, onCleanup, createEffect, createSignal, feed, post, untrack, type Child } from "@lantharos/adler";
import { colors, Button, Dialog, Scroll, t } from "@luft/porcelain";
import type { UpdateResult } from "./updates.tsx";
import { preview, size, type Installed, type Response } from "./data.ts";

interface Action extends Access {
  key: string;
  kind: "install" | "remove" | "update";
  name: string;
  size?: number;
  message?: string;
  source?: string;
  replacement?: string;
  revision?: number;
  title?: string;
  label?: string;
  details?: string[];
}
interface Progress {
  stage: string;
  fraction?: number;
  transfer?: { done: number; total: number };
}
const [installedFiles, remember] = createSignal<string[]>([]);
export const completed = installedFiles;
const [selection, select] = createSignal<Action | null>(null);
const [busy, setBusy] = createSignal(false);
const [error, setError] = createSignal("");
const [progress, setProgress] = createSignal<Progress | null>(null);
const [checking, setChecking] = createSignal(false);
const response = feed<Response<UpdateResult> & { revision: number }>("schelf.updates");
const [found, publish] = createSignal<ReturnType<typeof response>>(undefined);
export { found, checking };
const finished = feed<{ error?: string; cancelled: boolean }>("schelf.finished");
const report = feed<Progress>("schelf.progress");
export function enqueue(action: Action) {
  if (
    action.revision !== undefined &&
    !preview() &&
    !checking() &&
    !locked(action.key) &&
    action.revision === found()?.revision
  )
    post("schelf.update", { key: action.key, title: action.name, revision: action.revision });
}

export function confirm(action: Action) {
  batch(() => {
    setError("");
    select(action);
    setProgress(null);
  });
}
export function remove(record: Installed, name = record.name) {
  const source = record.source;
  const type =
    source === "appImage" ? "appimage" : ["folder", "system", "extension", "flatpak"].includes(source) ? source : "app";
  confirm({
    kind: "remove",
    key: "remove/" + record.key,
    name,
    message: t("remove-" + type, {
      name: source === "system" && record.name.toLowerCase() !== name.toLowerCase() ? record.name : name,
      folder: record.path ?? record.name,
    }),
  });
}
export function checkOnce() {
  if (!untrack(preview) && !untrack(found)) check();
}
export function check() {
  if (untrack(checking)) return;
  setChecking(true);
  post("schelf.check", null);
}
export function listen() {
  let recheck = false;
  const refreshUpdates = () => {
    if (untrack(checking)) recheck = true;
    else if (untrack(found)) check();
  };
  const updated = feed<string[]>("schelf.updated");
  createEffect(() => {
    const keys = updated();
    if (!keys) return;
    const done = new Set(keys);
    publish((current) =>
      current?.data
        ? { ...current, data: { ...current.data, apps: current.data.apps.filter((app) => !done.has(app.key)) } }
        : current,
    );
    if (untrack(checking)) recheck = true;
    onCleanup(after(200, () => post("schelf.inventory", null)));
  });
  const external = feed<number>("schelf.external");
  createEffect(() => {
    if (external()) {
      post("schelf.inventory", null);
      refreshUpdates();
    }
  });
  createEffect(() => {
    const latest = response();
    if (!latest) return;
    if (untrack(selection)?.revision !== undefined) select(null);
    publish(latest);
    setChecking(false);
    if (recheck) {
      recheck = false;
      check();
    }
  });
  createEffect(() => {
    const value = report();
    if (value) setProgress(value);
  });
  createEffect(() => {
    const value = finished();
    if (!value) return;
    batch(() => {
      const key = untrack(selection)?.key;
      if (key?.startsWith("remove/") && !value.cancelled && !value.error) remember([]);
      if (key?.startsWith("file/") && !value.cancelled && !value.error) remember((previous) => [...previous, key]);
      if (untrack(selection)?.key.startsWith("source/")) post("schelf.sources", null);
      setBusy(false);
      if (value.error) setError(value.error);
      else select(null);
      post("schelf.inventory", null);
      if (!value.error) refreshUpdates();
    });
  });
}

export function Review(compact: boolean) {
  const action = selection();
  if (!action) return null;
  const { kind, name, message, source, replacement } = action;
  const close = () => {
    if (!busy()) select(null);
  };
  const cancel = () => {
    if (busy()) post("schelf.cancel", null);
    else close();
  };
  const full = action.fullAccess;
  const key = replacement ? "replace" : kind;
  const title = t(kind === "remove" ? "remove-title" : `app-consent-${key}${full ? "-full" : ""}-title`, {
    name,
    replacement: replacement ?? "",
  });
  const label = t(kind === "remove" ? "remove-confirm" : `app-consent-${key}${full ? "-full" : ""}`);
  const denied = () => locked(action.key);
  const approve = () => {
    if (denied()) return;
    if (action.revision !== undefined) {
      enqueue(action);
      return close();
    }
    setBusy(true);
    setError("");
    setProgress(null);
    post("schelf.run", { key: action.key, title: action.name });
  };
  const permissions = listPermissions(action);
  const description = full
    ? "full-unsandboxed"
    : action.inShell
      ? "approved"
      : action.extension
        ? "extension-sandboxed"
        : "sandboxed";
  const scroll = (content: Child, height: number) => (
    <view class="flex-col min-h-0" style={{ height }}>
      <Scroll>{content}</Scroll>
    </view>
  );
  const list = (lines: string[]) => {
    const rows = (
      <view class="flex-col gap-2">
        {lines.map((line) => (
          <view>{line}</view>
        ))}
      </view>
    );
    return compact ? rows : scroll(rows, 140);
  };
  const access = <view class="text-muted">{permissions.join(" · ")}</view>;
  const body = (
    <view class="flex-col gap-2 text-sm">
      {() => denied() && <Managed />}
      {source && <view class="text-muted">{source}</view>}
      {!!action.details?.length && list(action.details)}
      {message && <view>{message}</view>}
      {(full || action.extension || action.access) && (
        <view>{t("app-consent-" + description, { name: replacement ?? name })}</view>
      )}
      {permissions.length > 0 &&
        (compact ? access : scroll(access, Math.min(144, (permissions.join(" · ").length / 42) * 20 + 30)))}
      {!!action.size && <view class="text-muted">{t("app-consent-size", { size: size(action.size) })}</view>}
      {() => error() && <view class="text-text">{error()}</view>}
      {() => {
        if (!busy()) return null;
        const current = progress();
        const stage = current?.stage;
        const status =
          stage === "waiting"
            ? "waiting-" + kind
            : stage === "downloading" || stage === "preparing"
              ? stage
              : kind === "install"
                ? "installing"
                : kind === "update"
                  ? "updating"
                  : "removing";
        const transfer = current?.transfer;
        return (
          <view class="flex-col gap-2">
            <view>
              {t("operation-" + status)}
              {transfer
                ? " · " + t("operation-transferred", { done: size(transfer.done), total: size(transfer.total) })
                : ""}
            </view>
            {current?.fraction != null && (
              <view class="h-1 bg-hover rounded-full">
                <view
                  class="h-1 rounded-full"
                  style={{ background: colors.accent, width: `${current.fraction * 100}%` }}
                />
              </view>
            )}
          </view>
        );
      }}
    </view>
  );
  return (
    <Dialog
      title={action.title ?? title}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={cancel} />
          <Button
            label={action.label ?? label}
            primary
            destructive={kind === "remove"}
            onClick={approve}
            busy={busy}
            disabled={() =>
              denied() || (action.revision !== undefined && (checking() || action.revision !== found()?.revision))
            }
          />
        </>
      }
    >
      {compact ? scroll(body, 196) : body}
    </Dialog>
  );
}
