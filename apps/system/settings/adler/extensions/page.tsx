import { createEffect, createMemo, createSignal, feed, onCleanup, type Child } from "@lantharos/adler";
import { Button, IconButton, Spinner, t } from "@luft/porcelain";
import type { Extension, PageSection } from "../../src/lib/bindings";
import { ORIGINS, PERMISSIONS } from "../../src/lib/panels/personalization/extensions/labels";
import { leftForAppearance, shown, subpageOf } from "../../src/lib/panels/personalization/extensions/visibility";
import { confirm, run } from "../connections/common";
import { heading, row } from "../controls";
import { empty, computer, Feature } from "../sections/shared";
import { declared, labeled, note, toggle } from "./controls";
import { sections } from "./items";

type State = [Extension[], boolean, boolean, boolean];
const state = feed<State | null>("settings.extensions");
const changed = feed<[string]>("settings.extension.changed");

function enabled(extension: Extension) {
  if (computer().preview || extension.state === "invalid") return;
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
      {!!listen.length && note(t("settings-extensions-permission-listen", { count: listen.length, ports: listen.join(", ") }))}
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
            t("settings-extensions-stop-inside"),
            <Button label={t("settings-extensions-stop")} onClick={() => run("stop", { id })} />,
            t("settings-extensions-stop-" + origin + "-description"),
          )}
        </>
      )}
      <view class="flex-col mt-4 gap-1">
        {note(t(ORIGINS[origin] ?? ORIGINS.own))}
        {version && note(t("settings-extensions-installed", { version }))}
        {!!ignored.length && labeled(t("settings-extensions-ignored", { count: ignored.length }), null, ignored.join(", "))}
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
  const [id, select] = createSignal("");
  const [key, enter] = createSignal("");
  const [page, update] = createSignal<PageSection[]>([]);
  const selected = createMemo(() => state()?.[0].find((ext) => ext.id === id()));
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
    if (!data) return empty("puzzle", "settings-extensions-unavailable");
    const ext = selected();
    if (!ext)
      return (
        <>
          {!data[3] && note(t("settings-extensions-needs-volume"))}
          {!data[0].length && empty("puzzle", "settings-extensions-none")}
          {data[0].map((item) => (
            <Feature icon="puzzle" title={item.name} description={item.problem || item.description}>
              {enabled(item)}
              <IconButton
                icon="chevron-right"
                label={item.name}
                onClick={() => {
                  enter("");
                  select(item.id);
                }}
              />
            </Feature>
          ))}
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
    const settings = custom.length
      ? leftForAppearance(ext, custom)
      : ext.settings.filter((setting) => !setting.hidden && shown(ext, setting));
    return (
      <>
        {back(ext.name, () => select(""))}
        {row(t("settings-extensions-enabled"), enabled(ext))}
        {note(ext.problem || ext.description)}
        {ext.state === "running" && (
          <>
            {sections(ext, custom, enter)}
            {!!settings.length && heading("settings-extensions-settings")}
            {settings.map((setting) => declared(ext, setting))}
          </>
        )}
        {permissions(ext)}
        {management(ext, data)}
      </>
    );
  };
}
