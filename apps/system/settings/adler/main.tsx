import { batch, createMemo, createSignal, feed, onKey } from "@lantharos/adler";
import { IconButton, NavItem, Scroll, Search, Shell, t } from "@luft/porcelain";
import { Appearance } from "./appearance";
import { details, panels, type Destination } from "./pages";
import { Gallery } from "./wallpaper";

const pages = {
  ...panels,
  appearance: { icon: "palette", title: "settings-page-appearance" },
  wallpaper: { icon: "image", title: "settings-page-wallpaper" },
  ...details,
};

const groups: Destination[][] = [["sounds", "keyboard", "mouse"], ["appearance", "windows", "accessibility"], ["privacy"]];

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
  const [history, setHistory] = createSignal<Destination[]>(["appearance"]);
  const [index, setIndex] = createSignal(0);
  const current = createMemo(() => history()[index()]!);
  const canBack = () => index() > 0;
  const canForward = () => index() + 1 < history().length;
  const back = () => {
    if (canBack()) setIndex((i) => i - 1);
  };
  const forward = () => {
    if (canForward()) setIndex((i) => i + 1);
  };
  const open = (id: Destination) => {
    if (current() !== id) {
      batch(() => {
        setHistory((previous) => [...previous.slice(0, index() + 1), id]);
        setIndex((i) => i + 1);
      });
    }
    setQuery("");
  };
  onKey((key) => {
    if (key.alt && key.key === "Left") back();
    if (key.alt && key.key === "Right") forward();
  });
  const title = (id: Destination) => t(pages[id].title);
  const nav = (id: Destination) => (
    <NavItem
      icon={pages[id].icon}
      label={title(id)}
      onClick={() => open(id)}
      selected={() =>
        current() === id || (id === "appearance" && !query() && (current() === "wallpaper" || current() in details))
      }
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
              <view class="flex-col gap-2.5">
                {groups.map((ids) => (
                  <view class="flex-col">{ids.map(nav)}</view>
                ))}
              </view>
            );
          const results = (Object.keys(pages) as Destination[]).filter((id) => title(id).toLocaleLowerCase().includes(term));
          return results.length ? results.map(nav) : <view class="text-sm text-muted p-3">{t("settings-search-empty")}</view>;
        }}
      </Scroll>
    </view>
  );
  const leading = (
    <view class="items-center">
      <IconButton icon="chevron-left" label={t("settings-navigate-back")} disabled={() => !canBack()} onClick={back} />
      <IconButton
        icon="chevron-right"
        label={t("settings-navigate-forward")}
        disabled={() => !canForward()}
        onClick={forward}
      />
    </view>
  );
  const problem = feed<boolean>("settings.error");
  return (
    <Shell title={() => title(current())} sidebar={sidebar} leading={leading}>
      {() => {
        const id = current();
        return (
          <Scroll>
            <view class="flex-col px-[34px] pt-2 pb-6">
              {() => problem() && <view class="text-sm text-text py-2">{t("settings-change-failed")}</view>}
              {id === "appearance" ? <Appearance open={open} /> : id === "wallpaper" ? <Gallery /> : pages[id].body()}
            </view>
          </Scroll>
        );
      }}
    </Shell>
  );
}
