import { createEffect, createMemo, createSignal, onCleanup, untrack, type Child } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { Button, Group, Spinner, t } from "@lantharos/kontur";
import type { Extension, PageSection } from "./types";
import { amountsOf, frameOf } from "./amounts.tsx";
import { ORIGINS, PERMISSIONS } from "./labels";
import { holdsAnywhere, shown, subpageOf } from "./visibility";
import { confirm, extensionList, run, type Roster, watchExtensions } from "./state.tsx";
import { heading, row } from "./rows.tsx";

import { preview } from "../store/data.ts";
import { declared, note, toggle } from "./controls";
import { sections } from "./items";

const changed = feed<[string]>("schelf.extension-changed");

function warning({ origin }: Extension, { developer, allowed }: Roster) {
  if (!allowed && !["store", "store-sandboxed", "development"].includes(origin))
    return t("settings-extensions-unreviewed-managed");
  if (origin === "copy" || origin === "folder")
    return t("settings-extensions-unreviewed-" + origin + (developer ? "" : "-sandboxed"));
  return null;
}

function summary(item: Extension, data: Roster) {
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

function enabled(extension: Extension) {
  if (preview() || extension.state === "invalid")
    return <view class="text-body text-muted">{t(extension.enabled ? "store-on" : "store-off")}</view>;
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
      <Group>
        <view class="flex-col pt-2">
          {permissions.map((key) => note(PERMISSIONS[key] ? t(PERMISSIONS[key]) : key))}
          {!!network.length && note(t("settings-extensions-permission-network", { hosts: network.join(", ") }))}
          {!!listen.length &&
            note(t("settings-extensions-permission-listen", { count: listen.length, ports: listen.join(", ") }))}
        </view>
      </Group>
    </view>
  );
}

function management(extension: Extension, { developer, allowed, add }: Roster, back: () => void) {
  const { id, name, origin, path, version, ignored } = extension;
  const approve = (op: "copy" | "folder") => {
    const label = t("settings-extensions-" + op);
    const explain = [
      t("settings-extensions-unreviewed-warning", { name }),
      t("settings-extensions-" + op + "-explained"),
      path,
    ];
    if (op === "folder") explain.push(t("settings-extensions-folder-only-yours"));
    return (
      <view
        class="flex-col rounded-row px-3 py-2 gap-1 hover:bg-hover active:bg-selected"
        accessibility={{ role: "button", label }}
        onClick={() =>
          confirm(t("settings-extensions-" + op + "-title", { name }), explain.join("\n\n"), label, op, { id, path })
        }
      >
        <view>{label}</view>
        <view class="text-body text-muted">{t("settings-extensions-" + op + "-description")}</view>
      </view>
    );
  };
  return (
    <>
      {origin === "own" && developer && !preview() && (
        <>
          {heading("settings-extensions-inside")}
          <Group>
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
          </Group>
        </>
      )}
      {(origin === "folder" || origin === "copy") && !preview() && (
        <Group>
          {origin === "folder" &&
            developer &&
            row(
              t("settings-extensions-reload"),
              <Button label={t("settings-extensions-reload-action")} onClick={() => run("reload", { id })} />,
              t("settings-extensions-reload-description"),
            )}
          {row(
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
        </Group>
      )}
      <view class="flex-col p-1 bg-raised rounded-group pt-3 gap-1">
        {note(t(ORIGINS[origin] ?? ORIGINS.own))}
        {version && note(t("settings-extensions-installed", { version }))}
        {!!ignored.length && row(t("settings-extensions-ignored", { count: ignored.length }), null, ignored.join(", "))}
        {!preview() && (
          <view class="px-3 pb-3">
            <Button
              label={t("settings-extensions-remove")}
              primary
              destructive
              onClick={() =>
                confirm(
                  t("settings-extensions-remove-title", { name }),
                  t("settings-extensions-remove-description"),
                  t("settings-extensions-remove"),
                  "remove",
                  { id },
                  back,
                )
              }
            />
          </view>
        )}
      </view>
    </>
  );
}

export function ExtensionPage({
  id,
  back,
  subpage,
  enter,
  title,
}: {
  id: string;
  back: () => void;
  subpage?: string;
  enter: (key: string) => void;
  title: (name: string) => void;
}) {
  watchExtensions();
  const [page, update] = createSignal<PageSection[]>([]);
  const selected = createMemo(() => extensionList()?.data?.find((ext) => ext.id.toLowerCase() === id.toLowerCase()));
  createEffect(() => {
    const ext = selected();
    if (!ext?.page || ext.state !== "running") {
      update([]);
      return;
    }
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
  const detail = createMemo(() => (subpage ? subpageOf(page(), subpage) : null));
  createEffect(() => title(detail()?.title ?? selected()?.name ?? t("store-extension-settings")));
  const amounts = amountsOf(selected, page);
  const frame = createMemo(() => {
    const ext = selected();
    const roster = { ...extensionList(), data: null };
    return frameOf([roster, ext, ext?.settings.map((setting) => shown(ext, setting)), page()]);
  });
  const content = (): Child => {
    const data = extensionList();
    if (data === undefined) return <Spinner />;
    const ext = selected();
    if ("error" in data || !ext)
      return (
        <Group>
          <view class="pt-2">{note("error" in data ? data.error : t("settings-extensions-unavailable"))}</view>
        </Group>
      );
    const custom = page();
    const sub = detail();
    if (sub) return <view class="flex-col gap-4">{sections(ext, sub.sections, amounts, enter)}</view>;
    const alert = ext.problem || (ext.state === "running" ? warning(ext, data) : summary(ext, data));
    const settings = ext.settings.filter(
      (setting) =>
        !setting.hidden &&
        shown(ext, setting) &&
        !holdsAnywhere(custom, setting.key) &&
        (!custom.length || !!setting.page),
    );
    return (
      <view class="flex-col gap-4">
        <Group>
          {row(t("settings-extensions-enabled"), enabled(ext))}
          {alert && <view class="pb-2">{note(alert)}</view>}
        </Group>
        {ext.state === "running" && (
          <>
            {sections(ext, custom, amounts, enter)}
            {!!settings.length && (
              <>
                {heading("settings-extensions-settings")}
                <Group>{settings.map((setting) => declared(ext, setting, amounts))}</Group>
              </>
            )}
          </>
        )}
        {permissions(ext)}
        {management(ext, data, back)}
      </view>
    );
  };
  return () => {
    frame();
    return untrack(content);
  };
}
