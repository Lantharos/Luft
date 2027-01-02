import { createEffect, createMemo, createResource, untrack, type Child } from "@lantharos/adler";
import { Button, Group, Spinner, t } from "@lantharos/kontur";
import {
  changeExtension,
  copyExtension,
  extensionPage,
  extensions,
  onExtensionPageChanged,
  preview,
  runExtensionFromFolder,
  stopUnreviewed,
  type Extension,
  type PageSection,
  type Roster,
} from "../commands.ts";
import { amountsOf, frameOf } from "./amounts.tsx";
import { declared, note, toggle } from "./controls.tsx";
import { sections } from "./items.tsx";
import { ORIGINS, PERMISSIONS, STOPPED } from "./labels.ts";
import { heading, row } from "./rows.tsx";
import { confirm, followExtensions } from "./state.tsx";
import { holdsAnywhere, shown, subpageOf } from "./visibility.ts";

const NONE: PageSection[] = [];

function warning({ origin }: Extension, { developer, allowed }: Roster) {
  if (!allowed && !["store", "store-sandboxed", "development"].includes(origin))
    return t("settings-extensions-unreviewed-managed");
  if (origin === "copy" || origin === "folder")
    return t(developer ? `settings-extensions-unreviewed-${origin}` : `settings-extensions-unreviewed-${origin}-sandboxed`);
  return null;
}

function summary(item: Extension, data: Roster) {
  const note = warning(item, data);
  const detail = () => {
    if (item.state === "needs-newer-luft") return t("settings-extensions-needs-newer-luft", { version: item.luft });
    if (item.state === "store-only" && note) return t("settings-extensions-store-only-unreviewed");
    const stopped = STOPPED[item.state];
    return stopped ? t(stopped) : item.description;
  };
  const rest = detail();
  return note && rest ? t("settings-extensions-unreviewed-summary", { note, rest }) : note || rest;
}

function enabled(extension: Extension) {
  if (preview() || extension.state === "invalid")
    return <view class="text-body text-muted">{t(extension.enabled ? "store-on" : "store-off")}</view>;
  return toggle(t("settings-extensions-on", { name: extension.name }), extension.enabled, (on) =>
    void changeExtension(extension.id, on ? "enable" : "disable"),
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
          {permissions.map((key) => {
            const label = PERMISSIONS[key];
            return note(label ? t(label) : key);
          })}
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
  const approve = (way: "copy" | "folder") => {
    const label = t(`settings-extensions-${way}`);
    const explain = [
      t("settings-extensions-unreviewed-warning", { name }),
      t(`settings-extensions-${way}-explained`),
      path,
    ];
    if (way === "folder") explain.push(t("settings-extensions-folder-only-yours"));
    const ask = () =>
      confirm({
        title: t(`settings-extensions-${way}-title`, { name }),
        detail: explain.join("\n\n"),
        action: label,
        work: () => (way === "copy" ? copyExtension(id, path) : runExtensionFromFolder(id, path)),
      });
    return (
      <view
        class="flex-col rounded-row px-3 py-2 gap-1 hover:bg-hover active:bg-selected"
        accessibility={{ role: "button", label }}
        onClick={ask}
      >
        <view>{label}</view>
        <view class="text-body text-muted">{t(`settings-extensions-${way}-description`)}</view>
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
              <Button label={t("settings-extensions-reload-action")} onClick={() => void changeExtension(id, "reload")} />,
              t("settings-extensions-reload-description"),
            )}
          {row(
            t(developer ? "settings-extensions-stop-inside" : "settings-extensions-forget"),
            <Button
              label={t(developer ? "settings-extensions-stop" : "settings-extensions-forget-action")}
              onClick={() => void stopUnreviewed(id)}
            />,
            t(
              developer
                ? `settings-extensions-stop-${origin}-description`
                : "settings-extensions-forget-description",
            ),
          )}
        </Group>
      )}
      <view class="flex-col p-1 bg-raised rounded-group pt-3 gap-1">
        {note(t(ORIGINS[origin] ?? ORIGINS.own!))}
        {version && note(t("settings-extensions-installed", { version }))}
        {!!ignored.length && row(t("settings-extensions-ignored", { count: ignored.length }), null, ignored.join(", "))}
        {!preview() && (
          <view class="px-3 pb-3">
            <Button
              label={t("settings-extensions-remove")}
              primary
              destructive
              onClick={() =>
                confirm({
                  title: t("settings-extensions-remove-title", { name }),
                  detail: t("settings-extensions-remove-description"),
                  action: t("settings-extensions-remove"),
                  work: () => changeExtension(id, "remove").then(back),
                })
              }
            />
          </view>
        )}
      </view>
    </>
  );
}

/** What an extension shows on its page, and again whenever that or the extension changes. */
function createPage(extension: () => Extension | undefined) {
  const id = createMemo(() => {
    const current = extension();
    return current?.page && current.state === "running" ? current.id : undefined;
  });
  const page = createResource(id, extensionPage);
  onExtensionPageChanged((changed) => {
    if (changed === id()) page.reload();
  });
  let before: string | undefined;
  createEffect(() => {
    extension();
    const current = untrack(id);
    if (current === before) untrack(page.reload);
    before = current;
  });
  return () => page() ?? NONE;
}

interface ExtensionPageProps {
  id: string;
  subpage?: string;
  /** Names the page in the title bar. */
  title: (name: string) => void;
  enter: (subpage: string) => void;
  back: () => void;
}

export function ExtensionPage({ id, subpage, title, enter, back }: ExtensionPageProps) {
  followExtensions();
  const selected = createMemo(() =>
    extensions()?.extensions.find((extension) => extension.id.toLowerCase() === id.toLowerCase()),
  );
  const page = createPage(selected);
  const detail = createMemo(() => (subpage ? subpageOf(page(), subpage) : null));
  createEffect(() => title(detail()?.title ?? selected()?.name ?? t("store-extension-settings")));
  const amounts = amountsOf(selected, page);
  const frame = createMemo(() => {
    const ext = selected();
    const roster = { ...extensions(), extensions: null };
    return frameOf([roster, ext, ext?.settings.map((setting) => shown(ext, setting)), page()]);
  });
  const content = (): Child => {
    const data = extensions();
    if (!data) return <Spinner />;
    const ext = selected();
    if (!ext)
      return (
        <Group>
          <view class="pt-2">{note(data.problem ?? t("settings-extensions-unavailable"))}</view>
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
