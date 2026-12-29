import { Devices } from "./visual/devices";
import { useDevices } from "./connections/common";
import { batch, createEffect, post, createMemo, createSignal, feed, onKey } from "@lantharos/adler";
import { textFocused, dialogOpen, enter, DialogLayer, IconButton, NavItem, Scroll, Search, Shell, t } from "@luft/porcelain";
import { Home } from "./visual/home";
import { Appearance, appearanceStyle, Swatches } from "./appearance";
import { details, panels, type Destination } from "./pages";
import { Safety } from "./privacy/controls";
import { NavGrid } from "./visual/navigation";
import { computer, hardware, dialog, jump } from "./sections/shared";
import { Gallery } from "./wallpaper";

const pages = {
  ...panels,
  home: { icon: "house", title: "settings-page-home" },
  input: { icon: "keyboard", title: "settings-page-devices" },
  appearance: { icon: "palette", title: "settings-page-appearance" },
  wallpaper: { icon: "image", title: "settings-page-wallpaper" },
  ...details,
};

const groups: { plate: string; ids: Destination[] }[] = [
  { plate: "#737c8c", ids: ["home"] },
  { plate: "#357bb8", ids: ["network", "bluetooth"] },
  { plate: "#258279", ids: ["display", "sounds", "power", "input"] },
  { plate: "#9563b2", ids: ["appearance", "windows", "extensions", "accessibility"] },
  { plate: "#bd6947", ids: ["privacy", "accounts"] },
  { plate: "#616d88", ids: ["apps", "language", "system"] },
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
  encryption: "privacy",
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
  const page = computer().page?.split("/").pop() ?? feed<Destination>("window.restored")() ?? "home";
  const id = Object.hasOwn(routeNames, page) ? routeNames[page] : (page as Destination);
  return Object.hasOwn(pages, id) && visible(id) ? id : (groups.flatMap((group) => group.ids).find(visible) ?? "home");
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
  let transition: "back" | "forward" | "section" = "section";
  const canBack = () => index() > 0;
  const canForward = () => index() + 1 < history().length;
  const back = () => {
    if (canBack()) {
      transition = "back";
      setIndex((i) => i - 1);
    }
  };
  const forward = () => {
    if (canForward()) {
      transition = "forward";
      setIndex((i) => i + 1);
    }
  };
  const open = (id: Destination) =>
    batch(() => {
      if (!visible(id)) return;
      if (current() !== id) {
        transition = parent(id) === id ? "section" : "forward";
        setHistory((previous) => [...previous.slice(0, index() + 1), id]);
        setIndex((i) => i + 1);
      }
      setQuery("");
    });
  onKey((key) => {
    if (textFocused() || dialogOpen()) return;
    if (key.alt && key.key === "Left") back();
    if (key.alt && key.key === "Right") forward();
  });
  const battery = createMemo(() => hardware()?.battery);
  const wifi = createMemo(() => hardware()?.wifi);
  const bluetooth = createMemo(() => hardware()?.bluetooth);
  const title = (id: Destination) => t(id === "power" && battery() === false ? "settings-power-title" : pages[id].title);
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
  const navigationGroup = (...ids: (keyof typeof panels)[]) => <NavGrid ids={ids.filter(visible)} open={open} />;
  const nav = (id: Destination) => {
    const group = groups.find(({ ids }) => ids.includes(parent(id)))!;
    return (
      <NavItem
        plate={group.plate}
        icon={id === "network" && wifi() === false ? "ethernet-port" : pages[id].icon}
        label={title(id)}
        onClick={() => open(id)}
        selected={() => current() === id || (!query() && parent(current()) === id)}
      />
    );
  };
  const sidebar = (
    <view class="grow flex-col min-h-0">
      <Search value={query} onChange={setQuery} placeholder={t("settings-search")} />
      <Scroll>
        {() => {
          const term = query().trim().toLocaleLowerCase();
          if (!term)
            return (
              <view class="flex-col gap-3">
                {groups.map(({ ids }) => (
                  <view class="flex-col">
                    {ids.filter(visible).map((id) => () => (id !== "bluetooth" || bluetooth() !== false) && nav(id))}
                  </view>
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
    <view class="items-center gap-1">
      <IconButton
        icon="chevron-left"
        size={24}
        label={t("settings-navigate-back")}
        disabled={() => !canBack()}
        onClick={back}
      />
      <IconButton
        icon="chevron-right"
        size={24}
        label={t("settings-navigate-forward")}
        disabled={() => !canForward()}
        onClick={forward}
      />
    </view>
  );
  const problem = feed<boolean>("settings.error");
  return (
    <Shell
      title={() => {
        const label = title(current());
        return (
          <view class="min-w-0 truncate" style={enter(0, 4, 1, 170)}>
            {label}
          </view>
        );
      }}
      sidebarWidth={280}
      sidebar={sidebar}
      leading={leading}
      overlay={<DialogLayer current={dialog} />}
    >
      {() => {
        const id = current();
        return (
          <Scroll transition={transition}>
            <view class="flex-col px-[26px] pt-1 pb-6">
              {() => problem() && <view class="text-sm text-text py-2">{t("settings-change-failed")}</view>}
              {id === "appearance" ? (
                <Appearance open={open} visible={visible} />
              ) : id === "wallpaper" ? (
                <Gallery />
              ) : id === "home" ? (
                <Home open={open} visible={visible} />
              ) : id === "input" ? (
                <Devices visible={visible} open={open} />
              ) : (
                <>
                  {id === "apps" && <view class="flex-col mb-3">{navigationGroup("startup", "permissions")}</view>}
                  {id === "privacy" && visible("encryption") && <Safety />}
                  {id === "privacy" && navigationGroup("permissions", "keyring", "sharing", "remote", "encryption")}
                  {id === "colors" && (
                    <view class="flex-col">
                      {appearanceStyle()}
                      <Swatches />
                    </view>
                  )}
                  {id === "system" && <view class="flex-col mb-3">{navigationGroup("updates", "encryption")}</view>}
                  {() => pages[id].body()}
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
