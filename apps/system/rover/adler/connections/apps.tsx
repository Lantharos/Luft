import { createMemo, createSignal, feed, post, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, Scroll, Spinner, t } from "@luft/porcelain";
import { printableType } from "../../src/lib/utils/classify";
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

export function openIn(uri: string) {
  show({ app: uri });
  post("rover.applications", uri);
}

type Panel = { app: string; chooseDefault?: boolean } | { extension: string; uris: string[] };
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
export function appActions(entries: Entry[]) {
  const items: { label: string; icon: string; run: () => void }[] = [];
  if (!entries.length || entries.some((entry) => entry.locked || !entry.uri.startsWith("file:"))) return items;
  const uris = entries.map((e) => e.uri);
  if (entries.every((e) => !e.directory && printableType(e.mimeType)))
    items.push({ label: t("rover-menu-print"), icon: "printer", run: () => post("rover.print", uris) });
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
      class="items-center h-10 shrink-0 gap-3 px-2 rounded-[10px] hover:bg-hover"
      style={{ opacity: disabled ? 0.5 : 1 }}
      accessibility={{ role: "button", label, disabled }}
      onClick={() => {
        if (!disabled) run();
      }}
    >
      {icon ? <image class="size-6" src={icon} fit="contain" /> : <Icon name="app-window" />}
      <view class="grow min-w-0 text-sm truncate">{label}</view>
      {preferred && <view class="text-[13px] text-muted">{t("rover-open-in-default")}</view>}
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
        <view class="grow text-[13px] text-muted">{t("rover-properties-opens-with")}</view>
        <Button
          label={data[1].default?.name ?? t("rover-properties-choose-app")}
          onClick={() => {
            closeProperties();
            show({ app: uri, chooseDefault: true });
          }}
        />
      </view>
    );
  };
}
function picker(browser: Browser, uri: string, chooseDefault = false) {
  const [more, expand] = createSignal(false);
  const suggested = createMemo(() => {
    const result = applications();
    if (result?.[0] !== uri) return null;
    const { default: preferred, others } = result[1];
    return preferred ? [preferred, ...others] : others;
  });
  const choose = (app: App) => {
    close();
    if (chooseDefault) post("rover.defaultApp", [uri, app.id]);
    else if (app.id === "com.lantharos.rover.desktop") browser.execute({ action: "extract", uris: [uri] });
    else post("rover.launchWith", [uri, app.id]);
  };
  return () => {
    const other = more();
    const title = other ? "rover-open-in-other" : chooseDefault ? "rover-properties-choose-app" : "rover-open-with";
    return (
      <Dialog title={t(title)} onClose={close}>
        {() => {
          const recommended = suggested();
          if (!recommended || (other && !fileApps())) return <Spinner />;
          const apps = other
            ? fileApps()!.filter((app) => !recommended.some((item) => item.id === app.id))
            : recommended;
          const preferred = applications()?.[1].default?.id;
          return (
            <>
              {apps.length ? (
                <view class="flex-col" style={{ height: Math.min(320, apps.length * 40) }}>
                  <Scroll>
                    {apps.map((app) => (
                      <Item icon={app.icon} label={app.name} preferred={app.id === preferred} run={() => choose(app)} />
                    ))}
                  </Scroll>
                </view>
              ) : (
                <view class="text-sm text-muted">{t(other ? "rover-open-in-none" : "rover-no-app")}</view>
              )}
              {!chooseDefault && (
                <view class="justify-start">
                  <Button
                    label={t(other ? "rover-toolbar-back" : "rover-open-in-other")}
                    onClick={() => {
                      if (!other) post("rover.fileApps", null);
                      expand(!other);
                    }}
                  />
                </view>
              )}
            </>
          );
        }}
      </Dialog>
    );
  };
}
export function AppDialogs({ browser }: { browser: Browser }) {
  return () => {
    const state = panel();
    if (!state) return null;
    if ("app" in state) return untrack(() => picker(browser, state.app, state.chooseDefault));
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
