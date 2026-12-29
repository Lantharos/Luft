import { SidebarProgress } from "./updates/activity";
import { rowSearch } from "./search";
import { launchPath } from "./launch";
import { NavGrid } from "./visual/navigation";
import { Devices } from "./visual/devices";
import { useDevices } from "./connections/common";
import { batch, createEffect, post, createMemo, createSignal, feed, onKey, untrack } from "@lantharos/adler";
import {
  textFocused,
  dialogOpen,
  enter,
  DialogLayer,
  IconButton,
  NavItem,
  Scroll,
  Search,
  Shell,
  t,
} from "@luft/porcelain";
import { Home } from "./visual/home";
import { Appearance } from "./appearance";
import { details, panels, type Destination, type Page } from "./pages";
import { tint, setActiveTint, type Tint } from "./visual/tints";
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

const groups: { group: Tint; ids: Destination[] }[] = [
  { group: "home", ids: ["home"] },
  { group: "connections", ids: ["network", "bluetooth"] },
  { group: "devices", ids: ["display", "sounds", "power", "input"] },
  { group: "look", ids: ["appearance", "windows", "extensions", "accessibility"] },
  { group: "protection", ids: ["privacy", "accounts"] },
  { group: "system", ids: ["apps", "language", "system"] },
];
const section: Partial<Record<Destination, Destination>> = {
  effects: "sounds",
  custom: "sounds",
  notificationSounds: "sounds",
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
const category = (id: Destination) => groups.find(({ ids }) => ids.includes(parent(id)))!.group;
const aliases: Partial<Record<Destination, string[]>> = {
  accounts: ["users", "add-account"],
  language: ["datetime", "region"],
  text: ["fonts"],
  updates: ["update-settings"],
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
  fonts: "text",
  cursors: "pointer",
  add: "accounts",
  region: "language",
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
  (!computer().oneApp || ["network", "sounds", "custom", "effects"].includes(id)) &&
  !computer().hidden.some((key) => {
    const leaf = key.split("/").pop()!;
    return (
      leaf === id ||
      (id === "remote" && leaf === "remote-login") ||
      (parent(id) === "privacy" && leaf === "protection") ||
      ((id === "keyring" || id === "remote") && leaf === "security") ||
      leaf === parent(id) ||
      (id === "encryption" && (leaf === "security" || leaf === "protection")) ||
      (key === "sound" && parent(id) === "sounds") ||
      (key === "system/update-settings" && id === "updates") ||
      (leaf === "cursors" && (id === "pointer" || id === "cursorStore")) ||
      (leaf === "fonts" && id === "text") ||
      (key === "appearance/taskbar" && id === "gust")
    );
  });
function start(): Destination {
  const path = launchPath();
  const page = path?.startsWith("extensions/")
    ? "extensions"
    : path === "sound/system"
      ? "effects"
      : (path?.split("/").pop() ?? feed<Destination>("window.restored")() ?? "home");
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
  const first = start();
  const root = parent(first);
  const initial =
    root === first
      ? [first]
      : [root, ...(["custom", "notificationSounds"].includes(first) ? ["effects" as const] : []), first];
  const [history, setHistory] = createSignal<Destination[]>(initial);
  const [index, setIndex] = createSignal(initial.length - 1);
  const pen = createMemo(() => hardware()?.pen);
  const mouse = createMemo(() => {
    const state = hardware();
    return !state || state.mouse || state.touchpad;
  });
  const available = (id: Destination) => (id === "pen" ? pen() === true : id !== "mouse" || mouse());
  const current = createMemo(() => {
    const id = history()[index()]!;
    return available(id) ? id : "input";
  });
  createEffect(() => {
    if (pen() !== false && mouse()) return;
    const missing = (id: Destination) => (id === "pen" && pen() === false) || (id === "mouse" && !mouse());
    const pages = untrack(history);
    if (!pages.some(missing)) return;
    const at = untrack(index);
    const remaining: Destination[] = [];
    let next = 0;
    for (const [i, id] of pages.entries()) {
      if (i !== at && missing(id)) continue;
      const page = missing(id) ? "input" : id;
      if (remaining.at(-1) !== page) remaining.push(page);
      if (i === at) next = remaining.length - 1;
    }
    batch(() => {
      setHistory(remaining);
      setIndex(next);
    });
  });
  useDevices(current);
  createEffect(() => {
    setActiveTint(category(current()));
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
      if (!visible(id) || !available(id)) return;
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
  const title = (id: Destination) =>
    t(id === "power" && battery() === false ? "settings-power-title" : pages[id].title);
  const destinations = (Object.keys(pages) as Destination[]).filter(visible);
  const rowsFor = rowSearch(visible);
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
  const body = (page: Page) => page.body({ open, visible });
  const nav = (id: Destination, spacing?: [number, number], setting?: string) => {
    return (
      <NavItem
        plate={tint(category(id))}
        spacing={spacing}
        icon={id === "network" && wifi() === false ? "ethernet-port" : pages[id].icon}
        label={setting ?? title(id)}
        detail={setting ? title(id) : undefined}
        trailing={id === "system" && !setting && (() => parent(current()) !== "system" && <SidebarProgress />)}
        onClick={() => open(id)}
        selected={() => !setting && (current() === id || (!query() && parent(current()) === id))}
      />
    );
  };
  const found = createMemo(() => {
    const term = query().trim().toLocaleLowerCase();
    if (!term) return { results: [], matches: [] };
    const shown = (id: Destination) => available(id) && (id !== "bluetooth" || bluetooth() !== false);
    const matches = rowsFor(term).filter((row) => shown(row.id) && title(row.id) !== row.title);
    const specific = new Set(matches.map((row) => row.id));
    const results = search
      .filter(
        (entry) =>
          shown(entry.id) &&
          (title(entry.id).toLocaleLowerCase().includes(term) ||
            (!specific.has(entry.id) && entry.terms.includes(term))),
      )
      .map((entry) => entry.id);

    return { results, matches };
  });
  const submit = () => {
    const { results, matches } = found();
    const first = results[0] ?? matches[0]?.id;
    if (first) open(first);
  };
  const sidebar = (
    <view class="grow flex-col min-h-0">
      <Search gap={6} value={query} onChange={setQuery} onSubmit={submit} placeholder={t("settings-search")} />
      <Scroll>
        {() => {
          const term = query().trim().toLocaleLowerCase();
          if (!term)
            return (
              <view class="flex-col">
                {groups.map(({ ids }) => () => {
                  const rows = ids.filter((id) => visible(id) && (id !== "bluetooth" || bluetooth() !== false));
                  return rows.map((id, index) => nav(id, [index === 0 ? 6 : 1, index === rows.length - 1 ? 6 : 0]));
                })}
              </view>
            );
          const { results, matches } = found();
          return results.length || matches.length ? (
            <view class="flex-col pt-1.5">
              {results.map((id) => nav(id))}
              {matches.map((row) => nav(row.id, undefined, row.title))}
            </view>
          ) : (
            <view class="text-sm text-muted p-3">{t("settings-search-empty")}</view>
          );
        }}
      </Scroll>
    </view>
  );
  const leading = (
    <view class="items-center gap-[7px] mr-2">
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
            <view class="flex-col pl-8 pr-[42px] pt-1.5 pb-6">
              {() => problem() && <view class="text-sm text-text py-2">{t("settings-change-failed")}</view>}
              {id === "appearance" ? (
                <Appearance open={open} visible={visible} />
              ) : id === "wallpaper" ? (
                <Gallery />
              ) : id === "home" ? (
                <Home open={open} visible={visible} />
              ) : id === "input" ? (
                <Devices visible={(id) => visible(id) && available(id)} open={open} />
              ) : (
                <>
                  {() => body(pages[id])}
                  {id === "taskbar" && link("gust")}
                  {id === "accounts" && visible("login") && (
                    <view class="mt-7">
                      <NavGrid ids={["login"]} open={open} />
                    </view>
                  )}
                </>
              )}
            </view>
          </Scroll>
        );
      }}
    </Shell>
  );
}
