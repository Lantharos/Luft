import { locked, Managed } from "../permissions/policy.tsx";
import { permissions as listPermissions, type Access } from "./access.ts";
import { batch, createEffect, createSignal, feed, post, untrack, type Child } from "@lantharos/adler";
import { colors, Button, Dialog, formats, Icon, Scroll, t } from "@luft/porcelain";
import { preview, size, type Installed } from "./data.ts";

interface Action extends Access {
  key: string;
  kind: "install" | "remove" | "update";
  name: string;
  size?: number;
  message?: string;
  source?: string;
  replacement?: string;
  updates?: Action[];
  title?: string;
  label?: string;
  details?: string[];
}
interface Progress {
  stage: string;
  fraction?: number;
  transfer?: { done: number; total: number };
}
let queue: Action[] = [];
const [installedFiles, remember] = createSignal<string[]>([]);
export const completed = installedFiles;
const [selection, select] = createSignal<Action | null>(null);
const [busy, setBusy] = createSignal(false);
const [error, setError] = createSignal("");
const [progress, setProgress] = createSignal<Progress | null>(null);
const [checking, setChecking] = createSignal(false);
const found = feed<{ checked: number; apps: Update[]; failed: string[]; ahead: string[] }>("schelf.updates");
const finished = feed<{ error?: string; cancelled: boolean }>("schelf.finished");
const report = feed<Progress>("schelf.progress");
function perform(action: Action) {
  setProgress(null);
  select(action);
  post("schelf.run", { key: action.key, title: action.name });
}

export function confirm(action: Action) {
  batch(() => {
    setError("");
    select(action);
    setProgress(null);
  });
}
export function remove(record: Installed) {
  const source = record.source;
  const type =
    source === "appImage" ? "appimage" : ["folder", "system", "extension", "flatpak"].includes(source) ? source : "app";
  confirm({
    kind: "remove",
    key: "remove/" + record.key,
    name: record.name,
    message: t("remove-" + type, { name: record.name, folder: record.path ?? record.name }),
  });
}
export function checkOnce() {
  if (!untrack(preview) && !untrack(found) && !untrack(checking)) check();
}
function check() {
  setChecking(true);
  post("schelf.check", null);
}
export function listen() {
  const external = feed<number>("schelf.external");
  createEffect(() => {
    if (external()) {
      post("schelf.inventory", null);
      if (untrack(found) && !untrack(checking)) check();
    }
  });
  createEffect(() => {
    if (found()) setChecking(false);
  });
  createEffect(() => {
    const value = report();
    if (value) setProgress(value);
  });
  createEffect(() => {
    const value = finished();
    if (!value) return;
    batch(() => {
      const next = queue.shift();
      if (next && !value.error && !value.cancelled) {
        perform(next);
        return;
      }
      queue = [];
      const key = untrack(selection)?.key;
      if (key?.startsWith("remove/") && !value.cancelled && !value.error) remember([]);
      if (key?.startsWith("file/") && !value.cancelled && !value.error) remember((previous) => [...previous, key]);
      if (untrack(selection)?.key.startsWith("source/")) post("schelf.sources", null);
      setBusy(false);
      if (value.error) setError(value.error);
      else select(null);
      post("schelf.inventory", null);
      if (untrack(found) && !value.error) check();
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
    queue = [];
    if (busy()) post("schelf.cancel", null);
    else close();
  };
  const full = action.fullAccess;
  const key = replacement ? "replace" : kind;
  const title = action.updates
    ? t("store-update-all", { count: action.updates.length })
    : t(kind === "remove" ? "remove-title" : `app-consent-${key}${full ? "-full" : ""}-title`, {
        name,
        replacement: replacement ?? "",
      });
  const label = action.updates
    ? t("updates-update-all")
    : t(kind === "remove" ? "remove-confirm" : `app-consent-${key}${full ? "-full" : ""}`);
  const denied = () => locked(action.key) || !!action.updates?.some((update) => locked(update.key));
  const approve = () => {
    if (denied()) return;
    setBusy(true);
    setError("");
    queue = action.updates?.slice(1) ?? [];
    perform(action.updates?.[0] ?? action);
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
      {action.updates && list(action.updates.map((entry) => entry.name))}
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
            disabled={denied}
          />
        </>
      }
    >
      {compact ? scroll(body, 196) : body}
    </Dialog>
  );
}

interface Update {
  key: string;
  source: string;
  name: string;
  from?: string;
  to?: string;
  size: number;
  store?: Access & { consent: Access; replacement?: string; widens: boolean };
}
function actionFor(entry: Update, group: Update[]) {
  const { key, store, source } = entry;
  return {
    kind: "update" as const,
    key: "update/" + key,
    name: group.length ? t(source === "system" ? "updates-system" : "store-debian") : entry.name,
    message: group.length ? t("store-all-packages") : store?.widens ? t("updates-widens") : undefined,
    size: group.length ? group.reduce((sum, item) => sum + item.size, 0) : entry.size,
    access: store?.access,
    inShell: store?.inShell,
    extension: store?.consent.extension,
    fullAccess: store?.consent.fullAccess,
    replacement: store?.replacement,
  };
}

export function AvailableUpdate({ record }: { record: Installed }) {
  return () => {
    const items = found()?.apps ?? [];
    const match = items.find((entry) => entry.key === record.key);
    if (!match) return null;
    const group =
      match.source === "system" || match.source === "debian"
        ? items.filter((entry) => entry.source === match.source)
        : [];
    const action = actionFor(match, group);
    return (
      <view class="items-center px-4 py-3 bg-raised rounded-[16px] gap-3">
        <view class="grow min-w-0 text-muted text-sm truncate">
          {[match.from, match.to].filter(Boolean).join(" → ")}
        </view>
        <Button
          label={t(group.length ? "store-update-group" : "app-update")}
          onClick={() => confirm(action)}
          disabled={checking}
        />
      </view>
    );
  };
}

type UpdateLink = "installed" | "sources";

export function Updates({ go }: { go: (page: UpdateLink) => void }) {
  const state = found();
  const items = state?.apps ?? [];
  const groups = new Map(
    ["system", "debian"].map((source) => [source, items.filter((entry) => source === entry.source)]),
  );
  const actions = items.flatMap((entry) => {
    const group = groups.get(entry.source) ?? [];
    return group.length && group[0] !== entry ? [] : [actionFor(entry, group)];
  });
  const canBatch =
    actions.length > 1 &&
    items.every(({ store }) => !store?.widens && !store?.replacement && !store?.inShell && !store?.consent.fullAccess);
  const total = actions.reduce((sum, item) => sum + item.size, 0);
  const updateAll = () =>
    confirm({
      kind: "update",
      key: actions[0]!.key,
      name: t("updates-title"),
      updates: actions,
      size: total,
    });
  const summary = () => {
    if (preview()) return t("store-preview");
    if (checking()) return t("updates-checking");
    if (!state) return t("store-check");
    if (items.length) return t("updates-available", { count: items.length });
    return t(state.failed.length ? "updates-none-found" : "updates-up-to-date");
  };
  const when = state && new Date(state.checked).toLocaleString(formats, { dateStyle: "short", timeStyle: "short" });
  const current = state && !state.failed.length && !items.length;
  return (
    <view class="flex-col gap-3">
      <view class="items-center gap-3 p-4 bg-raised rounded-[18px] flex-wrap">
        <view
          class="size-10 rounded-full items-center justify-center"
          style={{ borderColor: colors.selected, borderWidth: 2 }}
        >
          <Icon name={current ? "check" : "download"} size={20} color={current ? colors.accent : colors.text} />
        </view>
        <view class="grow w-0 min-w-[168px] flex-col gap-1">
          <view class="text-base font-semibold">{summary}</view>
          {() =>
            !checking() &&
            when && (
              <view class="text-sm text-muted">
                {total ? t("updates-checked-size", { size: size(total), when }) : t("updates-checked", { when })}
              </view>
            )
          }
        </view>
        {canBatch && <Button primary label={t("updates-update-all")} onClick={updateAll} disabled={checking} />}
        <Button label={t("updates-check-now")} onClick={check} disabled={!!preview()} busy={checking} />
      </view>
      {state?.failed.map((problem) => (
        <view class="text-muted text-sm">{problem}</view>
      ))}
      {!!state?.ahead.length && (
        <view class="text-text">{t("updates-with-restart") + " · " + state.ahead.join(", ")}</view>
      )}
      {!!items.length && (
        <view class="flex-col bg-raised rounded-[16px] px-4 py-1">
          {items.map((entry) => {
            const group = groups.get(entry.source) ?? [];
            if (group.length && group[0] !== entry) return null;
            const action = actionFor(entry, group);
            const version = [entry.from, entry.to].filter(Boolean).join(" → ");
            const subheading = [
              group.length ? group.map((item) => item.name).join(", ") : version,
              action.size ? size(action.size) : "",
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <view class="gap-4 items-center py-3">
                <view class="flex-col grow min-w-0 gap-1">
                  <view class="font-semibold text-base truncate">{action.name}</view>
                  {subheading && <view class="text-muted text-sm truncate">{subheading}</view>}
                </view>
                <Button
                  label={t(
                    group.length ? "store-update-group" : entry.store?.widens ? "updates-review" : "updates-update",
                  )}
                  disabled={checking}
                  onClick={() => confirm(action)}
                />
              </view>
            );
          })}
        </view>
      )}
      <view class="flex-wrap gap-3">
        {(["installed", "sources"] as const).map((target) => {
          const label = t("title-" + target);
          return (
            <view
              class="grow w-0 min-w-[192px] h-[60px] px-4 gap-3 items-center bg-raised rounded-[16px] hover:bg-hover active:bg-selected"
              accessibility={{ role: "button", label }}
              onClick={() => go(target)}
            >
              <Icon name={target === "installed" ? "drive-harddisk" : "layers"} size={18} />
              <view class="grow min-w-0 text-[15px] font-medium truncate">{label}</view>
              <Icon name="chevron-right" size={15} color={colors.muted} />
            </view>
          );
        })}
      </view>
    </view>
  );
}
