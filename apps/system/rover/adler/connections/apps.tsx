import { createMemo, createSignal, feed, post, untrack, createSubmenu, type Key } from "@lantharos/adler";
import { Button, Dialog, Icon, MenuChevron, MenuPopup, Scroll, Spinner, colors, t } from "@luft/kontur";
import { printableType } from "../files/classify";
import type { Item as MenuItem } from "../actions.tsx";
import type { Browser, Entry } from "../model.ts";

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
export function appActions(entries: Entry[]) {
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

export function OpenInMenu({
  browser,
  uri,
  submenu,
  other = false,
}: {
  browser: Browser;
  uri: string;
  submenu: ReturnType<typeof createSubmenu>;
  other?: boolean;
}) {
  if (other) post("rover.fileApps", null);
  else post("rover.applications", uri);
  const child = createSubmenu();
  const [highlight, pick] = createSignal(submenu.focusFirst() ? 0 : -1);
  const [keyboard, navigating] = createSignal(submenu.focusFirst());
  const list = createMemo(() => {
    const suggested = suggestedApps(uri);
    if (!suggested || !other) return suggested;
    const known = new Set(suggested.map((app) => app.id));
    return fileApps()?.filter((app) => !known.has(app.id)) ?? null;
  });
  function choose(app: App) {
    browser.setMenu(null);
    post("rover.launchWith", [uri, app.id]);
  }
  function key({ key }: Key) {
    if (key === "Escape" || key === "Left") return submenu.close();
    const apps = list();
    if (!apps) return;
    const count = apps.length + (other ? 0 : 1);
    if (!count) return;
    const index = highlight();
    navigating(true);
    if (key === "Up") return pick(index <= 0 ? count - 1 : index - 1);
    if (key === "Down") return pick((index + 1) % count);
    if (key === "Home") return pick(0);
    if (key === "End") return pick(count - 1);
    if (key === "Right" && index === apps.length && !other) return child.open(index, true);
    if (key === "Return" || key === "KP_Enter") {
      const app = apps[index];
      if (app) choose(app);
      else if (!other && index === apps.length) child.open(index, true);
    }
  }
  function row(index: number, label: string, app?: App) {
    return (
      <view
        class="h-[34px] shrink-0 items-center px-2.5 gap-2.5 rounded-small hover:bg-hover"
        style={() => ({ background: highlight() === index ? colors.selected : undefined })}
        accessibility={{ role: "menuitem", label }}
        onHover={(over) => {
          if (!app) child.hover(index, over);
          else if (over) child.close();
          if (over) {
            navigating(false);
            pick(index);
          }
        }}
        onClick={() => (app ? choose(app) : child.open(index))}
      >
        {app?.icon ? (
          <image class="size-5" src={app.icon} fit="contain" />
        ) : (
          <Icon name={app ? "app-window" : "ellipsis"} size={16} />
        )}
        <view class="grow min-w-0 text-body truncate">{label}</view>
        {app && app.id === applications()?.[1].default?.id && (
          <view class="text-muted text-caption">{t("rover-open-in-default")}</view>
        )}
        {!app && <MenuChevron side="right" open={() => child.active() === index} />}
        {!app && (() => child.active() === index && <OpenInMenu uri={uri} browser={browser} submenu={child} other />)}
      </view>
    );
  }
  return (
    <MenuPopup width={250} side="right" align="start" gap={9} shift={-7} onClose={submenu.close} onKey={key}>
      {() => {
        const apps = list();
        if (!apps)
          return (
            <view class="h-[34px] items-center justify-center">
              <Spinner />
            </view>
          );
        return (
          <>
            {apps.length ? (
              <view class="flex-col" style={{ height: Math.min(9, apps.length) * 34 }}>
                <Scroll
                  reveal={() =>
                    keyboard() && highlight() >= 0 && highlight() < apps.length ? [highlight() * 34, 34] : undefined
                  }
                >
                  {apps.map((app, i) => row(i, app.name, app))}
                </Scroll>
              </view>
            ) : (
              <view class="text-body text-muted p-2">
                {t(other ? "rover-open-in-none" : "rover-open-in-no-suggestions")}
              </view>
            )}
            {!other && (
              <>
                <view class="h-px mx-2 my-1 bg-line shrink-0" />
                {row(apps.length, t("rover-open-in-other"))}
              </>
            )}
          </>
        );
      }}
    </MenuPopup>
  );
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
