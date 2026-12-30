import { createSignal, feed, post, untrack } from "@lantharos/adler";
import { AppIcon, Button, Dialog, Icon, Scroll, Spinner, t, type MenuItem } from "@luft/kontur";
import { printableType } from "../files/classify";
import type { Entry } from "../model.ts";

interface App {
  id: string;
  name: string;
  icon: string | null;
}
interface Choice {
  kind: "choice" | "separator";
  label: string;
  key: string;
  icon: string | null;
  disabled: boolean;
  keepsMenuOpen: boolean;
}
interface Action {
  id: string;
  label: string;
  icon: string | null;
  multiple: boolean;
  kind: "files" | "folders" | "any";
  types: string[];
  extensions: string[];
  items: Choice[] | null;
}
const extensions = feed<Action[]>("rover.extensions");
const convertible = feed<boolean>("rover.convertible");
const applications = feed<[string, { default: App | null; others: App[] }]>("rover.applications");
const fileApps = feed<App[]>("rover.fileApps");

type Panel = { app: string } | { extension: string; uris: string[] };
const [panel, show] = createSignal<Panel | null>(null);
const close = () => show(null);
function matches(action: Action, entry: Entry) {
  if (entry.directory) return action.kind !== "files";
  if (action.kind === "folders") return false;
  if (!action.types.length && !action.extensions.length) return true;
  const mime = entry.mimeType ?? "";
  const extension = entry.name.includes(".") ? entry.name.slice(entry.name.lastIndexOf(".") + 1).toLowerCase() : "";
  return (
    action.types.some((type) => type === mime || type === mime.split("/")[0] + "/*") ||
    action.extensions.some((key) => key.toLowerCase() === extension)
  );
}
function localFiles(entries: Entry[]) {
  return entries.length > 0 && entries.every((entry) => !entry.locked && entry.uri.startsWith("file:"));
}
export function printAction(entries: Entry[]): MenuItem | undefined {
  if (!localFiles(entries) || !entries.every((entry) => !entry.directory && printableType(entry.mimeType))) return;
  return {
    label: t("rover-menu-print"),
    icon: "printer",
    hint: `${t("rover-key-ctrl")}+P`,
    run: () =>
      post(
        "rover.print",
        entries.map((entry) => entry.uri),
      ),
  };
}
export function fileActions(entries: Entry[]) {
  const items: MenuItem[] = [];
  if (!localFiles(entries)) return items;
  const uris = entries.map((e) => e.uri);
  const print = printAction(entries);
  if (print) items.push(print);
  if (convertible() && entries.every((e) => !e.directory))
    items.push({ label: t("rover-menu-convert"), icon: "refresh-cw", run: () => post("rover.convert", uris) });
  for (const action of extensions() ?? []) {
    if ((entries.length > 1 && !action.multiple) || !entries.every((e) => matches(action, e))) continue;
    items.push({
      label: action.label,
      icon: "puzzle",
      run: () => {
        if (!action.items) return post("rover.extension", [action.id, "", uris]);
        post("rover.actionOpened", action.id);
        show({ extension: action.id, uris });
      },
    });
  }
  return items;
}
function Item({
  icon,
  label,
  disabled,
  preferred,
  run,
}: {
  icon: string | null;
  label: string;
  disabled?: boolean;
  preferred?: boolean;
  run: () => void;
}) {
  return (
    <view
      class="items-center h-10 shrink-0 gap-3 px-2 rounded-row hover:bg-hover"
      style={{ opacity: disabled ? 0.5 : 1 }}
      accessibility={{ role: "button", label, disabled }}
      onClick={() => {
        if (!disabled) run();
      }}
    >
      {icon ? <image class="size-6" src={icon} fit="contain" /> : <Icon name="app-window" />}
      <view class="grow min-w-0 text-body truncate">{label}</view>
      {preferred && <view class="text-caption text-muted">{t("rover-open-in-default")}</view>}
    </view>
  );
}
export function DefaultApp({ uri, closeProperties }: { uri: string; closeProperties: () => void }) {
  post("rover.applications", uri);
  return () => {
    const data = applications();
    if (data?.[0] !== uri || (!data[1].default && !data[1].others.length)) return;
    return (
      <view class="items-center gap-2">
        <view class="grow text-caption text-muted">{t("rover-properties-opens-with")}</view>
        <Button
          label={data[1].default?.name ?? t("rover-properties-choose-app")}
          onClick={() => {
            closeProperties();
            show({ app: uri });
          }}
        />
      </view>
    );
  };
}
/** The apps that suit a file best, its usual one first. */
export function OpenWith({ uri }: { uri: string }) {
  post("rover.applications", uri);
  return () => {
    const apps = suggestedApps(uri)?.slice(0, 3);
    if (!apps?.length) return;
    return (
      <view class="flex-col" style={{ margin: [0, -8, 0, -8] }}>
        <view class="text-caption text-muted px-2 pb-1">{t("rover-open-with")}</view>
        {apps.map((app) => (
          <Item icon={app.icon} label={app.name} run={() => post("rover.launchWith", [uri, app.id])} />
        ))}
      </view>
    );
  };
}
function suggestedApps(uri: string) {
  const result = applications();
  if (result?.[0] !== uri) return null;
  const { default: preferred, others } = result[1];
  return preferred ? [preferred, ...others] : others;
}

function defaultPicker(uri: string) {
  return (
    <Dialog title={t("rover-properties-choose-app")} onClose={close}>
      {() => {
        const apps = suggestedApps(uri);
        if (!apps) return <Spinner />;
        if (!apps.length) return <view class="text-body text-muted">{t("rover-no-app")}</view>;
        return (
          <view class="flex-col" style={{ height: Math.min(320, apps.length * 40) }}>
            <Scroll>
              {apps.map((app) => (
                <Item
                  icon={app.icon}
                  label={app.name}
                  preferred={app.id === applications()?.[1].default?.id}
                  run={() => {
                    close();
                    post("rover.defaultApp", [uri, app.id]);
                  }}
                />
              ))}
            </Scroll>
          </view>
        );
      }}
    </Dialog>
  );
}

/** The apps that could open a file, those that suit it first and the others in a menu of their own. */
export function openIn(uri: string): MenuItem {
  let asked = false;
  let askedAll = false;
  const row = (app: App): MenuItem => ({
    label: app.name,
    leading: () => <AppIcon src={() => app.icon} size={18} />,
    hint: app.id === applications()?.[1].default?.id ? t("rover-open-in-default") : undefined,
    run: () => post("rover.launchWith", [uri, app.id]),
  });
  function others() {
    if (!askedAll) post("rover.fileApps", null);
    askedAll = true;
    const suited = new Set(suggestedApps(uri)?.map((app) => app.id));
    const rest = fileApps()?.filter((app) => !suited.has(app.id));
    if (!rest) return null;
    return [rest.length ? rest.map(row) : [{ label: t("rover-open-in-none"), disabled: true }]];
  }
  return {
    label: t("rover-menu-open-in"),
    icon: "app-window",
    submenu: () => {
      if (!asked) post("rover.applications", uri);
      asked = true;
      const apps = suggestedApps(uri);
      return (
        apps &&
        [apps.map(row), [{ label: t("rover-open-in-other"), icon: "ellipsis", submenu: others }]].filter(
          (group) => group.length > 0,
        )
      );
    },
  };
}

export function AppDialogs() {
  return () => {
    const state = panel();
    if (!state) return null;
    if ("app" in state) return untrack(() => defaultPicker(state.app));
    const action = extensions()?.find((a) => a.id === state.extension);
    if (!action?.items) return null;
    return (
      <Dialog title={action.label} onClose={close}>
        <view class="flex-col" style={{ height: Math.min(360, action.items.length * 40) }}>
          <Scroll>
            {action.items.map((item) =>
              item.kind === "separator" ? (
                <view class="h-px bg-line" />
              ) : (
                <Item
                  label={item.label}
                  icon={item.icon}
                  disabled={item.disabled}
                  run={() => {
                    if (!item.keepsMenuOpen) close();
                    post("rover.extension", [action.id, item.key, state.uris]);
                  }}
                />
              ),
            )}
          </Scroll>
        </view>
      </Dialog>
    );
  };
}
