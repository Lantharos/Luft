import { createEffect, createSignal, post, untrack } from "@lantharos/adler";
import { Button, bytes, Dialog, openDialog, t } from "@luft/kontur";
import { accepted } from "../management/activity.tsx";
import { Abilities } from "../permissions/abilities.tsx";
import { locked, Managed } from "../permissions/policy.tsx";
import { permissions as listPermissions, type Access } from "./access.ts";
import { checking, enqueue, found } from "./actions.ts";
import { type Installed } from "./data.ts";

export interface Action extends Access {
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

function Review({ action, close }: { action: Action; close: () => void }) {
  const { kind, name, message, source, replacement, revision, fullAccess: full } = action;
  const [busy, wait] = createSignal(false);
  const [error, fail] = createSignal("");
  const key = replacement ? "replace" : kind;
  const title = t(kind === "remove" ? "remove-title" : `app-consent-${key}${full ? "-full" : ""}-title`, {
    name,
    replacement: replacement ?? "",
  });
  const label = t(kind === "remove" ? "remove-confirm" : `app-consent-${key}${full ? "-full" : ""}`);
  const denied = () => locked(action.key);
  const outdated = () => revision !== undefined && revision !== found()?.revision;
  const leave = () => !busy() && close();
  const approve = () => {
    if (denied()) return;
    if (revision !== undefined) {
      enqueue(action);
      return close();
    }
    wait(true);
    fail("");
    post("schelf.run", { key: action.key, title: name });
  };
  createEffect(() => {
    const reply = accepted();
    if (!reply || !untrack(busy)) return;
    wait(false);
    if (reply.error) fail(reply.error);
    else close();
  });
  createEffect(() => {
    if (outdated()) close();
  });
  const permissions = listPermissions(action);
  const description = full
    ? action.reason
      ? "full-declared"
      : "full-unsandboxed"
    : action.inShell
      ? "approved"
      : action.extension
        ? "extension-sandboxed"
        : "sandboxed";
  return (
    <Dialog
      title={action.title ?? title}
      size={permissions.length ? "medium" : "small"}
      onClose={leave}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={leave} disabled={busy} />
          <Button
            label={action.label ?? label}
            primary
            destructive={kind === "remove"}
            onClick={approve}
            busy={busy}
            disabled={() => denied() || (revision !== undefined && checking())}
          />
        </>
      }
    >
      <view class="flex-col gap-3 text-body">
        {() => denied() && <Managed />}
        {(source || !!action.size) && (
          <view class="text-muted">
            {[source, action.size && t("app-consent-size", { size: bytes(action.size) })].filter(Boolean).join(" · ")}
          </view>
        )}
        {action.details?.map((line) => (
          <view>{line}</view>
        ))}
        {message && <view>{message}</view>}
        {(full || action.extension || action.access) && (
          <view>{t("app-consent-" + description, { name: replacement ?? name, reason: action.reason ?? "" })}</view>
        )}
        {!!permissions.length && <Abilities rows={permissions} />}
        {() => error() && <view class="text-danger">{error()}</view>}
      </view>
    </Dialog>
  );
}

/** Asks before installing, updating or removing something. */
export function confirm(action: Action) {
  openDialog((close) => <Review action={action} close={close} />);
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
