import { onKey, shortcutKey, type Key } from "@lantharos/adler";
import { Button, colors, Empty, focusSearch, Icon, List, searchFocused, dialogOpen, t } from "@lantharos/kontur";
import type { Hit } from "../commands.ts";
import { listing } from "../files.tsx";
import { kind, label, parentOf, when } from "../folder/entries.ts";
import { Art } from "../listing/art/entry.tsx";
import { EntryName } from "../listing/name.tsx";
import type { Browser } from "../model.ts";
import type { Tabs } from "../navigation/tabs.tsx";
import { Filters } from "./filters.tsx";
import { find } from "./find.ts";

export function searchShortcut() {
  onKey((key) => {
    if (!dialogOpen() && key.ctrl && key.shift && shortcutKey(key) === "f") focusSearch(true);
  });
}

function Result({ app, hit }: { app: Browser; hit: Hit }) {
  const folder = () => hit.location ?? label(app.current()!);
  return (
    <view class="w-full px-2.5 items-center gap-3">
      <view class="size-9 shrink-0 items-center justify-center">
        <Art entry={hit} size={30} height={36} />
      </view>
      <EntryName app={app} entry={hit}>
        {() => (
          <view class="grow w-0 min-w-0 flex-col gap-0.5">
            <view class="text-body text-text truncate-middle">{hit.name}</view>
            <view class="text-caption text-muted truncate">
              {hit.snippet ?? `${kind(hit)} · ${when(hit.timestamp)}`}
            </view>
          </view>
        )}
      </EntryName>
      <view
        class="items-center gap-1.5 min-w-0 px-2.5 h-8 rounded-full hover:bg-hover"
        style={{ maxWidth: "42%" }}
        accessibility={{ role: "button", label: `${t("rover-menu-show-in-folder")} ${folder()}` }}
        onClick={() => app.revealIn(parentOf(hit.uri), hit.uri)}
      >
        <Icon name="folder" size={14} color={colors.muted} />
        <view class="text-caption min-w-0 truncate-middle text-muted">{folder}</view>
      </view>
    </view>
  );
}

export function SearchResults({ app, tabs }: { app: Browser; tabs: Tabs }) {
  const search = find(app);
  const shared = listing(app, tabs);

  function leave() {
    app.search("");
    focusSearch(false);
  }
  onKey(({ key, repeat, alt, ctrl, logo }) => {
    if (dialogOpen() || !searchFocused() || alt || ctrl || logo) return;
    const files = app.files();
    if (key === "Escape") return leave();
    if ((key === "Return" || key === "KP_Enter") && !repeat) {
      const chosen = app.selected() ?? files[0];
      if (chosen) app.activate(chosen);
    }
    if (key !== "Up" && key !== "Down") return;
    const next = files[Math.max(0, app.selectedIndex() + (key === "Down" ? 1 : -1))];
    if (next) app.select(next.uri);
  });
  function press({ key, repeat, alt, ctrl, logo }: Key) {
    if (alt || ctrl || logo) return;
    if (key === "space" && !repeat) app.inspect(true);
    else if (key === "Escape") leave();
    else return;
    return true;
  }
  const title = t("rover-search-title", { folder: label(app.current()!) });
  return (
    <view class="flex-col grow min-w-0 min-h-0 pt-2" accessibility={{ role: "group", label: title }}>
      <Filters search={search} />
      <List
        {...shared}
        label={title}
        start={undefined}
        onOffset={undefined}
        items={app.files}
        rowHeight={54}
        onKey={press}
        menu={(entries) => (entries.length ? shared.menu(entries) : [])}
        onFiles={undefined}
        empty={() => {
          if (!search.asked()) return <Empty icon="search" title={title} />;
          if (search.busy()) return;
          return (
            <Empty
              icon="search"
              title={t("rover-search-nothing")}
              action={
                <Button
                  label={t("rover-empty-clear-search")}
                  onClick={() => {
                    search.reset();
                    focusSearch(true);
                  }}
                />
              }
            />
          );
        }}
      >
        {(hit) => () => <Result app={app} hit={hit()} />}
      </List>
    </view>
  );
}
