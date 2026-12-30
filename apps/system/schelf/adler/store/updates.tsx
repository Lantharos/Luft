import { app, apps, createMemo, feed, tone } from "@lantharos/adler";
import { colors, Button, formats, Icon, t, enter } from "@luft/kontur";
import { activityFor, ActivityFor } from "../management/activity.tsx";
import { locked, Managed } from "../permissions/policy.tsx";
import { check, checking, confirm, enqueue, found } from "./actions.tsx";
import type { Access } from "./access.ts";
import { path, preview, size, type Installed } from "./data.ts";

export interface UpdateResult {
  apps: Update[];
  failed: string[];
  ahead: string[];
  sabine: { version: string; apps: string[] } | null;
  stranded: string[];
}

interface Update {
  id: string;
  icon?: string;
  desktop?: string;
  key: string;
  source: string;
  name: string;
  from?: string;
  to?: string;
  size: number;
  platform: boolean;
  store?: Access & {
    consent: Access & { permissions?: { unsandboxed?: string } };
    replacement?: string;
    widens: boolean;
    movesInside: boolean;
    movesOut: boolean;
  };
}

function needsReview({ store }: Update) {
  return !!(store?.widens || store?.replacement || store?.movesInside);
}

function actionFor(entry: Update, group: Update[], revision: number) {
  const { key, store, source } = entry;
  return {
    kind: "update" as const,
    revision,
    key: "update/" + key,
    name: group.length ? t(source === "system" ? "updates-system" : "store-debian") : entry.name,
    message: store?.movesInside
      ? t("updates-moves-inside")
      : store?.movesOut
        ? t("updates-moves-out")
        : store?.widens
          ? t("updates-widens")
          : undefined,
    size: group.length ? group.reduce((sum, item) => sum + item.size, 0) : entry.size,
    access: store?.access,
    inShell: store?.inShell,
    extension: store?.consent.extension,
    fullAccess: store?.consent.fullAccess,
    reason: store?.consent.permissions?.unsandboxed,
    replacement: store?.replacement,
  };
}

function inProgress(keys: string[]) {
  const op = activityFor(keys);
  return createMemo(() => !!op());
}

function updateGroups(items: Update[], revision: number) {
  const groups = new Map(
    ["system", "debian"].map((source) => [source, items.filter((entry) => source === entry.source)]),
  );
  return items.flatMap((entry) => {
    const group = groups.get(entry.source) ?? [];
    if (group.length && group[0] !== entry) return [];
    const keys = group.length ? group.map((item) => item.key) : [entry.key];
    const review = needsReview(entry);
    const label = t(group.length ? "store-update-group" : review ? "updates-review" : "updates-update");
    const action = actionFor(entry, group, revision);
    const run = () => (review ? confirm(action) : enqueue(action));
    return [{ entry, group, keys, label, action, run, review }];
  });
}

const rows = createMemo(() => {
  const current = found();
  return current?.data ? updateGroups(current.data.apps, current.revision) : [];
});
const byKey = createMemo(() => {
  const index = new Map<string, ReturnType<typeof rows>[number]>();
  for (const row of rows()) for (const key of row.keys) index.set(key, row);
  return index;
});

export function shortcut(record: Installed) {
  const row = byKey().get(record.key);
  if (!row || checking() || locked(row.action.key)) return;
  return { label: row.label, run: row.run };
}

export function AvailableUpdate({ record }: { record: Installed }) {
  return () => {
    const row = byKey().get(record.key);
    if (!row) return null;
    const { entry: match, keys, action, label, run } = row;
    const active = inProgress(keys);
    return () =>
      !active() && (
        <view class="items-center px-4 py-3 bg-raised rounded-group gap-3">
          <view class="grow min-w-0 text-muted text-body truncate">
            {[match.from, match.to].filter(Boolean).join(" → ")}
          </view>
          <Button label={label} onClick={run} disabled={() => checking() || locked(action.key)} />
        </view>
      );
  };
}

function UpdateIcon({ entry, grouped }: { entry: Update; grouped: boolean }) {
  const icon =
    grouped || entry.platform ? "" : entry.icon || app((entry.desktop ?? entry.id).replace(/\.desktop$/, "")).icon;
  const source = path(icon || "");
  const symbol = grouped
    ? "package"
    : entry.platform
      ? "layers"
      : entry.source === "extension"
        ? "application-x-addon"
        : "application-x-executable";
  return (
    <view class="size-10 shrink-0 items-center justify-center">
      {() =>
        source() ? (
          <image class="size-10" src={source} fit="contain" />
        ) : (
          <Icon name={symbol} color={colors.soft} size={29} />
        )
      }
    </view>
  );
}

const updateError = feed<{ revision: number; error: string }>("schelf.updateError");

function UpToDate() {
  const icons = [
    ...new Set(
      apps()
        .filter((app) => app.launchable && app.icon)
        .map((app) => app.icon),
    ),
  ];
  const count = icons.length >= 4 ? 4 : icons.length >= 2 ? 2 : 0;
  const fan = [
    [-92, -22, -11, 66],
    [92, -22, 11, 66],
    [-151, 19, -19, 44],
    [151, 19, 19, 44],
  ];
  return (
    <view class="grow flex-col items-center justify-center gap-5 px-6 pb-[68px]">
      <view class="w-full h-[146px] items-center justify-center" style={enter(0, 6, 0.96)}>
        {fan.slice(0, count).map(([x, y, rotate, size], index) => (
          <image
            class="absolute"
            style={{ x, y, rotate, width: size, height: size }}
            src={path(icons[Math.floor((index * icons.length) / count)]!)}
            fit="contain"
          />
        ))}
        <view
          class="size-[110px] items-center justify-center rounded-full"
          style={() => ({ background: tone(colors.accent) + "18" })}
        >
          <view
            class="size-[86px] items-center justify-center rounded-full"
            style={{ background: colors.accent, boxShadow: { y: 4, blur: 14, color: "#00000022" } }}
          >
            <Icon name="check" size={48} color={colors.accentText} />
          </view>
        </view>
      </view>
      <view class="text-title font-semibold" accessibility={{ role: "heading" }}>
        {t("updates-up-to-date")}
      </view>
      <Button label={t("updates-check-now")} onClick={check} busy={checking} />
    </view>
  );
}

export function Updates() {
  const response = found();
  const state = response?.data;
  const items = state?.apps ?? [];
  const entries = rows().map((row) => ({ ...row, active: inProgress(row.keys) }));
  const eligible = createMemo(() =>
    entries
      .filter(({ review, action, active }) => !active() && !review && !locked(action.key))
      .map(({ action }) => action),
  );
  const total = items.reduce((sum, item) => sum + item.size, 0);
  const updateAll = () => eligible().forEach(enqueue);
  const held = !!(state?.sabine || state?.stranded.length);
  const summary = () => {
    if (preview()) return t("store-preview");
    if (checking()) return t("updates-checking");
    if (!state) return t(response?.error ? "updates-title" : "store-check");
    if (items.length) return t("updates-available", { count: items.length });
    return t(state.failed.length || held ? "updates-none-found" : "updates-up-to-date");
  };
  const current = state && !held && !state.failed.length && !items.length;
  if (current && !state.ahead.length && !preview()) return <UpToDate />;
  const list = (names: string[]) => new Intl.ListFormat(formats).format(names);
  const notice = (icon: string, title: string, message: string) => (
    <view class="items-center gap-3 px-4 py-3 bg-raised rounded-group">
      <Icon name={icon} size={18} color={colors.muted} />
      <view class="flex-col gap-1 grow min-w-0">
        <view class="font-semibold">{title}</view>
        <view class="text-body text-muted">{message}</view>
      </view>
    </view>
  );
  return (
    <view class="flex-col gap-3 px-8 pt-1.5 pb-6">
      <view class="items-center gap-3 p-4 bg-raised rounded-group flex-wrap">
        <view
          class="size-10 rounded-full items-center justify-center"
          style={{ borderColor: colors.selected, borderWidth: 2 }}
        >
          <Icon
            name={current ? "check" : held && !items.length ? "hourglass" : "download"}
            size={20}
            color={current ? colors.accent : colors.text}
          />
        </view>
        <view class="grow w-0 min-w-[168px] flex-col gap-1">
          <view class="text-label font-semibold">{summary}</view>
          {() =>
            !checking() &&
            total > 0 && <view class="text-body text-muted">{t("app-size-download", { size: size(total) })}</view>
          }
        </view>
        {() =>
          eligible().length > 1 && (
            <Button primary label={t("updates-update-all")} onClick={updateAll} disabled={checking} />
          )
        }
        <Button label={t("updates-check-now")} onClick={check} disabled={!!preview()} busy={checking} />
      </view>
      {() => {
        const failure = updateError();
        return (
          failure && failure.revision === response?.revision && <view class="text-body text-muted">{failure.error}</view>
        );
      }}
      {response?.error && <view class="text-body text-muted">{response.error}</view>}
      {state?.failed.map((problem) => (
        <view class="text-muted text-body">{problem}</view>
      ))}
      {state?.sabine &&
        notice(
          "layers",
          t("updates-sabine-waiting", { version: state.sabine.version }),
          t("updates-sabine-waiting-for", { apps: list(state.sabine.apps) }),
        )}
      {!!state?.stranded.length &&
        notice(
          "hourglass",
          t("updates-sabine-stranded"),
          t("updates-sabine-stranded-for", { apps: list(state.stranded) }),
        )}
      {!!state?.ahead.length && notice("view-refresh", t("updates-with-restart"), list(state.ahead))}
      {[false, true].map((platform) => {
        const section = entries.filter(({ entry }) => entry.platform === platform);
        if (!section.length) return null;
        return (
          <view class="flex-col gap-2">
            {platform && <view class="text-label font-semibold pl-1.5 pt-2">{t("updates-platforms")}</view>}
            <view class="flex-col bg-raised rounded-group px-4 py-1">
              {section.map(({ entry, group, action, keys, label, run }) => {
                const version = [entry.from, entry.to].filter(Boolean).join(" → ");
                const subheading = [
                  group.length ? group.map((item) => item.name).join(", ") : version,
                  action.size ? size(action.size) : "",
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <view class="gap-3.5 items-center py-3">
                    <UpdateIcon entry={entry} grouped={group.length > 0} />
                    <view class="flex-col grow min-w-0 gap-1">
                      <view class="font-semibold text-label truncate">{action.name}</view>
                      {subheading && <view class="text-muted text-body truncate">{subheading}</view>}
                    </view>
                    <ActivityFor
                      keys={keys}
                      idle={() =>
                        locked(action.key) ? <Managed /> : <Button label={label} disabled={checking} onClick={run} />
                      }
                    />
                  </view>
                );
              })}
            </view>
          </view>
        );
      })}
    </view>
  );
}
