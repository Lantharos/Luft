import { policy, allowedPath, allowedPage } from "./visibility";
import { SidebarProgress } from "./updates/activity";
import { pageSearch, rowSearch, type SearchRow } from "./search";
import { launchPath, requestSection, setThemeFiles } from "./launch";
import { NavGrid } from "./visual/navigation";
import { Devices } from "./visual/devices";
import { ProfileEditor } from "./connections/network/profile";
import { useDevices } from "./connections/common";
import { batch, createEffect, post, createMemo, createSignal, feed, untrack } from "@lantharos/adler";
import {
  dialogOpen,
  HistoryButtons,
  PageTitle,
  PageBody,
  DialogLayer,
  SidebarItem,
  Scroll,
  Sidebar,
  Shell,
  t,
} from "@luft/kontur";
import { Home } from "./visual/home";
import { Appearance } from "./appearance";
import { details, panels, type Destination, type Page } from "./pages";
import { tint, setActiveTint, type Tint } from "./visual/tints";
import { computer, hardware, dialog, setDialog } from "./sections/shared";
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
  { group: "look", ids: ["appearance", "windows", "accessibility"] },
  { group: "protection", ids: ["privacy", "accounts"] },
  { group: "system", ids: ["apps", "language", "system"] },
];
const section: Partial<Record<Destination, Destination>> = {
  effects: "sounds",
  custom: "sounds",
  notificationSounds: "sounds",
  login: "accounts",
  signIn: "accounts",
  shortcuts: "input",
  dictation: "input",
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
  accounts: ["users"],
  language: ["datetime", "region"],
  text: ["fonts"],
  updates: ["update-settings"],
  system: ["about"],
  encryption: ["security"],
  network: ["wifi", "post"],
  windows: ["tiling"],
  input: ["input"],

  pointer: ["cursors"],
  colors: ["corners"],
};

const routeNames: Record<string, Destination> = {
  "sign-in": "signIn",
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
};
const visible = (id: Destination) => allowedPage(id, parent(id));
const topLevel = groups.flatMap((group) => group.ids);
function destination(path?: string): Destination | undefined {
  if (path && !allowedPath(path)) return;
  const page =
    path === "sound/system" ? "effects" : (path?.split("/").pop() ?? feed<Destination>("window.restored")() ?? "home");
  const id = Object.hasOwn(routeNames, page) ? routeNames[page] : (page as Destination);
  return Object.hasOwn(pages, id) && visible(id) ? id : undefined;
}

export function Main() {
  const ready = feed<boolean>("settings.ready");
  const hasPages = createMemo(() => ready() && topLevel.some(visible));
  let firstLaunch = true;
  createEffect(() => {
    if (ready() && !allowedPath("appearance/themes")) setThemeFiles([]);
  });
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
        const initialLaunch = firstLaunch;
        firstLaunch = false;
        if (!hasPages()) {
          requestSection();
          setDialog(null);
          post("settings.watch", "");
          return (
            <Shell title={<PageTitle text={() => t("settings-page-home")} />}>
              <view class="grow items-center justify-center text-muted">{t("ui-row-managed")}</view>
            </Shell>
          );
        }
        return untrack(() => <Settings initialLaunch={initialLaunch} />);
      }}
    </view>
  );
}

function Settings({ initialLaunch }: { initialLaunch: boolean }) {
  const [query, setQuery] = createSignal("");
  const path = initialLaunch ? launchPath(computer().args) : undefined;
  const first = destination(path) ?? topLevel.find(visible) ?? "home";
  requestSection(path);
  const root = parent(first);
  const initial =
    root === first
      ? [first]
      : [
          root,
          ...(first === "shortcuts"
            ? ["keyboard" as const]
            : ["custom", "notificationSounds"].includes(first)
              ? ["effects" as const]
              : []),
          first,
        ];
  type Entry = { id: Destination; profile?: string };
  const [history, setHistory] = createSignal<Entry[]>(initial.map((id) => ({ id })));
  const [index, setIndex] = createSignal(initial.length - 1);
  const pen = createMemo(() => hardware()?.pen);
  const mouse = createMemo(() => {
    const state = hardware();
    return !state || state.mouse || state.touchpad;
  });
  const available = (id: Destination) => (id === "pen" ? pen() === true : id !== "mouse" || mouse());
  const current = createMemo(() => {
    const id = history()[index()]!.id;
    if (!visible(id)) return visible(parent(id)) ? parent(id) : (topLevel.find(visible) ?? "home");
    return available(id) ? id : "input";
  });
  let previousPolicy = policy();
  createEffect(() => {
    if (policy() !== previousPolicy) {
      previousPolicy = policy();
      requestSection();
      setDialog(null);
    }
    const noPen = pen() === false;
    const noMouse = !mouse();
    const missing = (id: Destination) => !visible(id) || (id === "pen" && noPen) || (id === "mouse" && noMouse);
    const pages = untrack(history);
    if (!pages.some(({ id }) => missing(id))) return;
    const at = untrack(index);
    const remaining: Entry[] = [];
    let next = 0;
    for (const [i, entry] of pages.entries()) {
      const { id } = entry;
      if (i !== at && missing(id)) continue;
      const page = missing(id) ? { id: untrack(current), profile: undefined } : entry;
      if (remaining.at(-1)?.id !== page.id || remaining.at(-1)?.profile !== page.profile) remaining.push(page);
      if (i === at) next = remaining.length - 1;
    }
    batch(() => {
      setHistory(remaining);
      setIndex(next);
    });
  });
  const profile = createMemo(() => (current() === "network" ? history()[index()]!.profile : undefined));
  useDevices(() => profile() ?? current());
  createEffect(() => {
    policy();
    setActiveTint(category(current()));
    post("settings.watch", current());
    post("window.keep", current());
  });
  let transition: "back" | "forward" | "section" = "section";
  const canBack = () => index() > 0;
  const canForward = () => index() + 1 < history().length;
  const back = () => {
    if (canBack()) {
      requestSection();
      transition = "back";
      setIndex((i) => i - 1);
    }
  };
  const forward = () => {
    if (canForward()) {
      requestSection();
      transition = "forward";
      setIndex((i) => i + 1);
    }
  };
  const open = (id: Destination, path?: string, connection?: string) =>
    batch(() => {
      if (!visible(id) || !available(id) || (path && !allowedPath(path))) return;
      requestSection(path);
      if (current() !== id || profile() !== connection) {
        transition = !connection && parent(id) === id ? "section" : "forward";
        setHistory((previous) => [...previous.slice(0, index() + 1), { id, profile: connection }]);
        setIndex((i) => i + 1);
      }
      setQuery("");
    });
  const activation = feed<string[]>("settings.activate");
  let handled = initialLaunch ? undefined : untrack(activation);
  const waiting: string[][] = [];
  createEffect(() => {
    const args = activation();
    if (args && args !== handled) {
      waiting.push(args);
      handled = args;
    }
    if (!waiting.length || dialogOpen()) return;
    untrack(() => {
      const target = launchPath(waiting.splice(0).flat());
      const id = destination(target);
      if (id) open(id, target);
    });
  });
  const battery = createMemo(() => hardware()?.battery);
  const wifi = createMemo(() => hardware()?.wifi);
  const bluetooth = createMemo(() => hardware()?.bluetooth);
  const title = (id: Destination) =>
    t(id === "power" && battery() === false ? "settings-power-title" : pages[id].title);
  const rowsFor = rowSearch(visible);
  const search = createMemo(() =>
    (Object.keys(pages) as Destination[]).filter(visible).map((id) => ({
      id,
      terms: pageSearch(pages[id].title, aliases[id]),
    })),
  );
  const editProfile = (path: string) =>
    batch(() => {
      setDialog(null);
      open("network", undefined, path);
    });
  const body = (page: Page) => page.body({ open, visible, editProfile });
  const nav = (id: Destination, groupStart = false, setting?: SearchRow) => {
    return (
      <SidebarItem
        plate={tint(category(id))}
        groupStart={groupStart}
        icon={id === "network" && wifi() === false ? "ethernet-port" : pages[id].icon}
        label={setting?.title ?? title(id)}
        detail={setting ? title(id) : undefined}
        trailing={id === "system" && !setting && (() => parent(current()) !== "system" && <SidebarProgress />)}
        onClick={() => open(id, setting?.path)}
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
    const results = search()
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
    if (results[0]) open(results[0]);
    else if (matches[0]) open(matches[0].id, matches[0].path);
  };
  const sidebar = (
    <Sidebar value={query} onChange={setQuery} onSubmit={submit} placeholder={t("settings-search")}>
      {() => {
        const term = query().trim().toLocaleLowerCase();
        if (!term)
          return (
            <view class="flex-col">
              {groups.map(({ ids }, group) => () => {
                const rows = ids.filter((id) => visible(id) && (id !== "bluetooth" || bluetooth() !== false));
                return rows.map((id, index) => nav(id, group > 0 && index === 0));
              })}
            </view>
          );
        const { results, matches } = found();
        return results.length || matches.length ? (
          <view class="flex-col">
            {results.map((id) => nav(id))}
            {matches.map((row) => nav(row.id, false, row))}
          </view>
        ) : (
          <view class="text-body text-muted p-3">{t("settings-search-empty")}</view>
        );
      }}
    </Sidebar>
  );
  const leading = (
    <HistoryButtons
      back={back}
      forward={forward}
      canBack={canBack}
      canForward={canForward}
      backLabel={t("settings-navigate-back")}
      forwardLabel={t("settings-navigate-forward")}
    />
  );
  const problem = feed<boolean>("settings.error");
  return (
    <Shell
      title={<PageTitle text={() => (profile() ? t("settings-network-connection-settings") : title(current()))} />}
      sidebar={sidebar}
      leading={leading}
      overlay={<DialogLayer current={dialog} />}
    >
      {() => {
        policy();
        const id = current();
        const connection = profile();
        return (
          <Scroll transition={transition}>
            <PageBody>
              {() => problem() && <view class="text-body text-text py-2">{t("settings-change-failed")}</view>}
              {connection ? (
                <ProfileEditor path={connection} back={back} />
              ) : id === "appearance" ? (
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
                  {id === "taskbar" && visible("gust") && (
                    <view class="mt-3">
                      <NavGrid ids={["gust"]} open={open} />
                    </view>
                  )}
                </>
              )}
            </PageBody>
          </Scroll>
        );
      }}
    </Shell>
  );
}
