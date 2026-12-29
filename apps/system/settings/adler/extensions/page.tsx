import { createEffect, createMemo, createSignal, feed, onCleanup, type Child } from "@lantharos/adler";
import { Button, colors, Icon, IconButton, Spinner, t } from "@luft/porcelain";
import type { Extension, PageSection } from "../../src/lib/bindings";
import { ORIGINS, PERMISSIONS } from "../../src/lib/panels/personalization/extensions/labels";
import { leftForAppearance, shown, subpageOf } from "../../src/lib/panels/personalization/extensions/visibility";
import { confirm, run } from "../connections/common";
import { Group, heading, row } from "../controls";
import { launchPath, takeSection } from "../launch";
import { computer } from "../sections/shared";
import { declared, labeled, note, toggle } from "./controls";
import { sections } from "./items";

type State = [Extension[], boolean, boolean, boolean];
const state = feed<State | null>("settings.extensions");
const changed = feed<[string]>("settings.extension.changed");

function warning({ origin }: Extension, [, developer, allowed]: State) {
  if (!allowed && !["store", "store-sandboxed", "development"].includes(origin))
    return t("settings-extensions-unreviewed-managed");
  if (origin === "copy" || origin === "folder")
    return t("settings-extensions-unreviewed-" + origin + (developer ? "" : "-sandboxed"));
  return null;
}

function summary(item: Extension, data: State) {
  const note = warning(item, data);
  const detail = () => {
    if (item.state === "needs-newer-luft") return t("settings-extensions-needs-newer-luft", { version: item.luft });
    if (item.state === "store-only" && note) return t("settings-extensions-store-only-unreviewed");
    if (["failed", "crashed", "invalid", "store-only"].includes(item.state))
      return t("settings-extensions-" + item.state);
    return item.description;
  };
  const rest = detail();
  return note && rest ? t("settings-extensions-unreviewed-summary", { note, rest }) : note || rest;
}

export function ExtensionRows({ page }: { page: string }) {
  return () => {
    const data = state();
    if (!data) return null;
    return data[0].map((extension) => {
      if (extension.state !== "running") return null;
      const settings = extension.settings.filter((setting) => setting.page === page && shown(extension, setting));
      if (!settings.length) return null;
      return (
        <view class="flex-col gap-2">
          <view class="text-[15px] font-semibold px-2">{extension.name}</view>
          <view class="flex-col bg-raised rounded-[16px] px-4">
            {settings.map((setting) => declared(extension, setting))}
          </view>
          {note(warning(extension, data))}
        </view>
      );
    });
  };
}

function enabled(extension: Extension) {
  if (computer().preview || extension.state === "invalid")
    return (
      <view class="text-sm text-muted">
        {t(extension.enabled ? "settings-sound-system-on" : "settings-sound-system-off")}
      </view>
    );
  return toggle(t("settings-extensions-on", { name: extension.name }), extension.enabled, (on) =>
    run(on ? "enable" : "disable", { id: extension.id }),
  );
}

function permissions(extension: Extension) {
  const { permissions, network, listen } = extension;
  if (!permissions.length && !network.length && !listen.length) return;
  return (
    <view class="flex-col gap-2">
      {heading("settings-extensions-permissions")}
      {permissions.map((key) => note(PERMISSIONS[key] ? t(PERMISSIONS[key]) : key))}
      {!!network.length && note(t("settings-extensions-permission-network", { hosts: network.join(", ") }))}
      {!!listen.length &&
        note(t("settings-extensions-permission-listen", { count: listen.length, ports: listen.join(", ") }))}
    </view>
  );
}

function management(extension: Extension, [, developer, allowed, add]: State) {
  const { id, name, origin, path, version, ignored } = extension;
  const approve = (op: "copy" | "folder") => {
    const label = t("settings-extensions-" + op);
    const explain = [
      t("settings-extensions-unreviewed-warning", { name }),
      t("settings-extensions-" + op + "-explained"),
      path,
    ];
    if (op === "folder") explain.push(t("settings-extensions-folder-only-yours"));
    return labeled(
      label,
      <Button
        label={label}
        onClick={() =>
          confirm(t("settings-extensions-" + op + "-title", { name }), explain.join("\n\n"), label, op, { id, path })
        }
      />,
      t("settings-extensions-" + op + "-description"),
    );
  };
  return (
    <>
      {origin === "own" && developer && !computer().preview && (
        <>
          {heading("settings-extensions-inside")}
          {!allowed ? (
            note(t("settings-extensions-unreviewed-managed"))
          ) : !add ? (
            note(t("settings-extensions-inside-needs-volume"))
          ) : (
            <>
              {approve("copy")}
              {approve("folder")}
            </>
          )}
        </>
      )}
      {(origin === "folder" || origin === "copy") && !computer().preview && (
        <>
          {origin === "folder" &&
            developer &&
            labeled(
              t("settings-extensions-reload"),
              <Button label={t("settings-extensions-reload-action")} onClick={() => run("reload", { id })} />,
              t("settings-extensions-reload-description"),
            )}
          {labeled(
            t(developer ? "settings-extensions-stop-inside" : "settings-extensions-forget"),
            <Button
              label={t(developer ? "settings-extensions-stop" : "settings-extensions-forget-action")}
              onClick={() => run("stop", { id })}
            />,
            t(
              developer
                ? "settings-extensions-stop-" + origin + "-description"
                : "settings-extensions-forget-description",
            ),
          )}
        </>
      )}
      <view class="flex-col mt-4 gap-1">
        {note(t(ORIGINS[origin] ?? ORIGINS.own))}
        {version && note(t("settings-extensions-installed", { version }))}
        {!!ignored.length &&
          labeled(t("settings-extensions-ignored", { count: ignored.length }), null, ignored.join(", "))}
        {!computer().preview && (
          <view>
            <Button
              label={t("settings-extensions-remove")}
              destructive
              onClick={() =>
                confirm(
                  t("settings-extensions-remove-title", { name }),
                  t("settings-extensions-remove-description"),
                  t("settings-extensions-remove"),
                  "remove",
                  { id },
                )
              }
            />
          </view>
        )}
      </view>
    </>
  );
}

function back(label: string, go: () => void) {
  return (
    <view class="items-center gap-2 pb-2">
      <IconButton icon="go-previous" label={t("settings-navigate-back")} onClick={go} />
      <view class="text-[18px] font-semibold text-text truncate">{label}</view>
    </view>
  );
}

export function ExtensionsPage() {
  const path = launchPath();
  const requested = path?.startsWith("extensions/") && takeSection(path) ? path.slice("extensions/".length) : "";
  const [id, select] = createSignal(requested.toLowerCase());
  const [key, enter] = createSignal("");
  const [page, update] = createSignal<PageSection[]>([]);
  const selected = createMemo(() => state()?.[0].find((ext) => ext.id.toLowerCase() === id()));
  createEffect(() => {
    const ext = selected();
    update([]);
    if (!ext?.page || ext.state !== "running") return;
    let active = true;
    let serial = 0;
    const load = () => {
      const ticket = ++serial;
      run<PageSection[]>("page", { id: ext.id }, (sections) => {
        if (active && ticket === serial) update(sections);
      });
    };
    load();
    let first = true;
    createEffect(() => {
      const current = changed();
      if (!first && current?.[0] === ext.id) load();
      first = false;
    });
    onCleanup(() => {
      active = false;
    });
  });
  return (): Child => {
    const data = state();
    if (data === undefined) return <Spinner />;
    if (!data) return note(t("settings-extensions-unavailable"));
    const ext = selected();
    if (!ext)
      return (
        <>
          <view class="flex-col bg-raised rounded-[16px] overflow-hidden">
            {data[0].length ? (
              data[0].map((item, index) => (
                <view class="flex-col">
                  {index > 0 && <view class="mx-4 h-[1px] bg-line" />}
                  <view
                    class="items-center px-4 py-3 gap-3 hover:bg-hover"
                    style={{ minHeight: 64, pressed: { background: colors.selected } }}
                    accessibility={{ role: "button", label: item.name }}
                    onClick={() => {
                      enter("");
                      select(item.id.toLowerCase());
                    }}
                  >
                    <view class="grow min-w-0 flex-col gap-0.5">
                      <view class="text-sm font-medium truncate">{item.name}</view>
                      <view class="text-[13px] text-muted truncate">{summary(item, data)}</view>
                    </view>
                    {enabled(item)}
                    <Icon name="chevron-right" size={15} color={colors.muted} />
                  </view>
                </view>
              ))
            ) : (
              <view class="p-4">{t("settings-extensions-none")}</view>
            )}
          </view>
          {!data[3] && <view class="px-2 pt-2 text-[13px] text-muted">{t("settings-extensions-needs-volume")}</view>}
        </>
      );
    const custom = page();
    const sub = subpageOf(custom, key());
    if (sub)
      return (
        <>
          {back(sub.title, () => enter(""))}
          {sections(ext, sub.sections, enter)}
        </>
      );
    const alert = ext.problem || (ext.state === "running" ? warning(ext, data) : summary(ext, data));
    const settings = custom.length
      ? leftForAppearance(ext, custom)
      : ext.settings.filter((setting) => !setting.hidden && shown(ext, setting));
    return (
      <>
        {back(ext.name, () => select(""))}
        <Group>
          {row(t("settings-extensions-enabled"), enabled(ext))}
          {alert && <view class="pb-2">{note(alert)}</view>}
        </Group>
        {ext.state === "running" && (
          <>
            {sections(ext, custom, enter)}
            {!!settings.length && (
              <>
                {heading("settings-extensions-settings")}
                <Group>{settings.map((setting) => declared(ext, setting))}</Group>
              </>
            )}
          </>
        )}
        {permissions(ext)}
        {management(ext, data)}
      </>
    );
  };
}
