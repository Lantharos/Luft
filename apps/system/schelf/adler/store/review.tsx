import { createEffect, createTask } from "@lantharos/adler";
import { Button, bytes, Dialog, openDialog, t } from "@lantharos/kontur";
import type { Entry } from "../commands.ts";
import { start } from "../management/operations.ts";
import { Abilities } from "../permissions/abilities.tsx";
import { locked, Managed } from "../permissions/policy.tsx";
import { checking, enqueue, found } from "../updates/look.ts";
import { permissions as listPermissions, type Access } from "./access.ts";

export interface Action extends Access {
  /** The plan it does. */
  key: string;
  kind: "install" | "remove" | "update";
  name: string;
  size?: number | null;
  message?: string;
  source?: string;
  /** What takes its place. */
  replacement?: string | null;
  /** The look an update was found in. */
  revision?: number;
  title?: string;
  label?: string;
  details?: string[];
}

function Review({ action, close }: { action: Action; close: () => void }) {
  const { kind, name, key, message, source, replacement, revision, fullAccess: full } = action;
  const starting = createTask(async () => {
    await start(key, name);
    close();
  });
  const { busy, error } = starting;
  const change = replacement ? "replace" : kind;
  const question = { name, replacement: replacement ?? "" };
  const title =
    change === "remove"
      ? t("remove-title", { name })
      : full
        ? t(`app-consent-${change}-full-title`, question)
        : t(`app-consent-${change}-title`, question);
  const label =
    change === "remove"
      ? t("remove-confirm")
      : full
        ? t(`app-consent-${change}-full`)
        : t(`app-consent-${change}`);
  const denied = () => locked(key);
  const leave = () => !busy() && close();
  const approve = () => {
    if (denied()) return;
    if (revision === undefined) return void starting.run();
    enqueue({ key, name, revision });
    close();
  };
  createEffect(() => {
    if (revision !== undefined && revision !== found()?.revision) close();
  });
  const permissions = listPermissions(action);
  const note = full
    ? action.reason && t("app-full-access-declared", { reason: action.reason })
    : action.inShell && t("app-abilities-inside-luft");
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
        {note && <view class="text-muted">{note}</view>}
        {!!permissions.length && <Abilities rows={permissions} />}
        {() => error() && <view class="text-danger">{error()!.message}</view>}
      </view>
    </Dialog>
  );
}

/** Asks before installing, updating or removing something. */
export function confirm(action: Action) {
  openDialog((close) => <Review action={action} close={close} />);
}

export function remove(record: Entry, name = record.name) {
  const { source } = record;
  const type =
    source === "appImage" ? "appimage" : source === "folder" || source === "system" ? source : ("app" as const);
  confirm({
    kind: "remove",
    key: "remove/" + record.key,
    name,
    message:
      source === "extension"
        ? undefined
        : t(`remove-${type}`, {
            name: source === "system" && record.name.toLowerCase() !== name.toLowerCase() ? record.name : name,
            folder: record.path ?? record.name,
          }),
  });
}
