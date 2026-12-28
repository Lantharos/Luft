import { useDevices } from "./connections/common";
import { batch, createEffect, post, createMemo, createSignal, feed, onKey } from "@lantharos/adler";
import { textFocused, dialogOpen, ToolbarGroup, IconButton, NavItem, Scroll, Search, Shell, t } from "@luft/porcelain";
import { Group } from "./controls";
import { Appearance } from "./appearance";
import { details, panels, type Destination } from "./pages";
import { computer, dialog, jump, navigation } from "./sections/shared";
import { Desktop, Gallery } from "./wallpaper";

const pages = {
  ...panels,
  home: { icon: "house", title: "settings-page-home" },
  input: { icon: "keyboard", title: "settings-page-devices" },
  appearance: { icon: "palette", title: "settings-page-appearance" },
  wallpaper: { icon: "image", title: "settings-page-wallpaper" },
  ...details,
};

const groups: Destination[][] = [
  ["home"],
  ["network", "bluetooth"],
  ["display", "sounds", "power", "input"],
  ["appearance", "windows", "extensions", "accessibility"],
  ["privacy", "accounts"],
  ["apps", "language", "system"],
];
const section: Partial<Record<Destination, Destination>> = {
  login: "accounts",
  keyring: "privacy",
  sharing: "privacy",
  remote: "privacy",
  wallpaper: "appearance",
  gust: "appearance",
  keyboard: "input",
  mouse: "input",
  pen: "input",
  printers: "input",
  updates: "system",
  encryption: "system",
  defaults: "apps",
  startup: "apps",
  permissions: "apps",
};
const parent = (id: Destination): Destination => (id in details ? "appearance" : (section[id] ?? id));
const aliases: Partial<Record<Destination, string[]>> = {
  language: ["datetime", "region"],
  system: ["about"],
  encryption: ["security"],
  network: ["wifi", "ethernet", "post", "proxy", "vpn", "firewall"],
  windows: ["tiling"],
  input: ["input"],
  keyboard: ["shortcuts", "dictation"],
  pointer: ["cursors"],
  colors: ["corners"],
};

const routeNames: Record<string, Destination> = {
  "remote-login": "remote",
  protection: "privacy",
  protections: "privacy",
  "secure-boot": "encryption",
  "update-settings": "updates",
  sound: "sounds",
  datetime: "language",
  about: "system",
  security: "encryption",
  recovery: "encryption",
  vpn: "network",
  firewall: "network",
  wifi: "network",
  ethernet: "network",
  proxy: "network",
  post: "network",
  tiling: "windows",
  shortcuts: "keyboard",
  dictation: "keyboard",
};
const visible = (id: Destination) =>
  !computer().hidden.some((key) => {
    const leaf = key.split("/").pop()!;
    return (
      leaf === id ||
      (id === "remote" && leaf === "remote-login") ||
      (parent(id) === "privacy" && leaf === "protection") ||
      ((id === "keyring" || id === "remote") && leaf === "security") ||
      leaf === parent(id) ||
      (id === "encryption" && (leaf === "security" || leaf === "protection")) ||
      (key === "sound" && id === "sounds") ||
      (key === "appearance/taskbar" && id === "gust")
    );
  });
function start(): Destination {
  const page = computer().page?.split("/").pop() ?? feed<Destination>("window.restored")() ?? "appearance";
  const id = Object.hasOwn(routeNames, page) ? routeNames[page] : (page as Destination);
  return Object.hasOwn(pages, id) && visible(id) ? id : (groups.flat().find(visible) ?? "home");
}

export function Main() {
  const ready = feed<boolean>("settings.ready");
  return (
    <view class="w-full h-full">
      {() => {
        if (ready() === undefined) return null;
        if (!ready()) {
          return (
            <view class="w-full h-full items-center justify-center bg-surface text-text">
              {t("settings-schemas-unavailable")}
            </view>
          );
        }
        return <Settings />;
      }}
    </view>
  );
}

function Settings() {
  const [query, setQuery] = createSignal("");
  const [history, setHistory] = createSignal<Destination[]>([start()]);
  const [index, setIndex] = createSignal(0);
  const current = createMemo(() => history()[index()]!);
  useDevices(current);
  createEffect(() => {
    post("settings.watch", current());
    post("window.keep", current());
  });
  const canBack = () => index() > 0;
  const canForward = () => index() + 1 < history().length;
  const back = () => {
    if (canBack()) setIndex((i) => i - 1);
  };
  const forward = () => {
    if (canForward()) setIndex((i) => i + 1);
  };
  const open = (id: Destination) => {
    if (!visible(id)) return;
    if (current() !== id) {
      batch(() => {
        setHistory((previous) => [...previous.slice(0, index() + 1), id]);
        setIndex((i) => i + 1);
      });
    }
    setQuery("");
  };
  onKey((key) => {
    if (textFocused() || dialogOpen()) return;
    if (key.alt && key.key === "Left") back();
    if (key.alt && key.key === "Right") forward();
  });
  const title = (id: Destination) => t(pages[id].title);
  const destinations = (Object.keys(pages) as Destination[]).filter(visible);
  const search = destinations.map((id) => {
    const keys = [pages[id].title, ...(aliases[id] ?? []).map((key) => "settings-page-" + key)];
    const terms = keys
      .flatMap((key) => [key, key + ".keywords"])
      .flatMap((key) => {
        const text = t(key);
        return text === key ? [] : [text];
      });
    return { id, terms: terms.join(" ").toLocaleLowerCase() };
  });
  const link = (id: Destination) => visible(id) && jump(title(id), () => open(id));
  const destination = (id: Destination) => visible(id) && navigation(title(id), pages[id].icon, () => open(id));
  const navigationGroup = (...ids: Destination[]) => {
    const links = ids.filter(visible);
    return links.length > 0 && <Group>{links.map(destination)}</Group>;
  };
  const nav = (id: Destination) => (
    <NavItem
      plate
      icon={pages[id].icon}
      label={title(id)}
      onClick={() => open(id)}
      selected={() => current() === id || (!query() && parent(current()) === id)}
    />
  );
  const sidebar = (
    <view class="grow flex-col min-h-0">
      <Search value={query} onChange={setQuery} placeholder={t("settings-search")} />
      <Scroll>
        {() => {
          const term = query().trim().toLocaleLowerCase();
          if (!term)
            return (
              <view class="flex-col gap-1.5">
                {groups.map((ids) => (
                  <view class="flex-col">{ids.filter(visible).map(nav)}</view>
                ))}
              </view>
            );
          const results = search.filter((entry) => entry.terms.includes(term)).map((entry) => entry.id);
          return results.length ? results.map(nav) : <view class="text-sm text-muted p-3">{t("settings-search-empty")}</view>;
        }}
      </Scroll>
    </view>
  );
  const leading = (
    <ToolbarGroup>
      <IconButton icon="chevron-left" label={t("settings-navigate-back")} disabled={() => !canBack()} onClick={back} />
      <IconButton
        icon="chevron-right"
        label={t("settings-navigate-forward")}
        disabled={() => !canForward()}
        onClick={forward}
      />
    </ToolbarGroup>
  );
  const username = feed<string>("settings.name");
  const problem = feed<boolean>("settings.error");
  return (
    <Shell title={() => title(current())} sidebar={sidebar} leading={leading} overlay={() => dialog()?.()}>
      {() => {
        const id = current();
        return (
          <Scroll>
            <view class="flex-col px-[34px] pt-2 pb-6">
              {() => problem() && <view class="text-sm text-text py-2">{t("settings-change-failed")}</view>}
              {id === "appearance" ? (
                <Appearance open={open} visible={visible} />
              ) : id === "wallpaper" ? (
                <Gallery />
              ) : id === "home" ? (
                <>
                  {visible("wallpaper") && (
                    <view class="h-[212px] mb-5">
                      <Desktop open={() => open("wallpaper")} />
                    </view>
                  )}
                  {visible("system") && navigation(computer().name, "monitor", () => open("system"), computer().os)}
                  {visible("accounts") &&
                    navigation(username() ?? computer().user, "user-round", () => open("accounts"), computer().login)}
                  {destination("appearance")}
                  {destination("gust")}
                  {destination("apps")}
                </>
              ) : id === "input" ? (
                navigationGroup("keyboard", "mouse", "pen", "printers")
              ) : (
                <>
                  {id === "system" && <view class="flex-col mb-3">{navigationGroup("updates", "encryption")}</view>}
                  {id === "apps" && navigationGroup("defaults", "startup", "permissions")}
                  {id === "privacy" && navigationGroup("permissions", "keyring", "sharing", "remote")}
                  {pages[id].body()}
                  {id === "taskbar" && link("gust")}
                  {id === "accounts" && link("login")}
                  {id === "windows" && link("apps")}
                </>
              )}
            </view>
          </Scroll>
        );
      }}
    </Shell>
  );
}
