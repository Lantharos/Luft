import { createMemo, createSignal } from "@lantharos/adler";
import { Sidebar, SidebarItem, t } from "@lantharos/kontur";
import { pages, type Destination } from "../pages";
import { hardware } from "../shared/system";
import { tint } from "../shared/tints";
import { SidebarProgress } from "../system/updates/status";
import { createSearch, type SearchRow } from "./search";
import { groups, present, sectionOf, tintOf } from "./sections";
import { visible } from "./visibility";

export function titleOf(id: Destination) {
  return t(id === "power" && hardware()?.battery === false ? "settings-power-title" : pages[id].title);
}

interface SettingsSidebarProps {
  current: () => Destination;
  open: (id: Destination, path?: string) => void;
}

export function SettingsSidebar({ current, open }: SettingsSidebarProps) {
  const [query, setQuery] = createSignal("");
  const search = createSearch(titleOf);
  const found = createMemo(() => search(query().trim().toLocaleLowerCase()));
  const show = (id: Destination, path?: string) => {
    open(id, path);
    setQuery("");
  };
  const wifi = createMemo(() => hardware()?.wifi);

  const item = (id: Destination, groupStart = false, row?: SearchRow) => (
    <SidebarItem
      plate={tint(tintOf(id))}
      groupStart={groupStart}
      icon={id === "network" && wifi() === false ? "ethernet-port" : pages[id].icon}
      label={row?.title ?? titleOf(id)}
      detail={row && titleOf(id)}
      trailing={id === "system" && !row && (() => sectionOf(current()) !== "system" && <SidebarProgress />)}
      onClick={() => show(id, row?.path)}
      selected={() => !row && (current() === id || (!query() && sectionOf(current()) === id))}
    />
  );

  const submit = () => {
    const { ids, rows } = found();
    if (ids[0]) show(ids[0]);
    else if (rows[0]) show(rows[0].id, rows[0].path);
  };

  return (
    <Sidebar search={{ label: t("settings-search"), value: query, onChange: setQuery, onSubmit: submit }}>
      {() => {
        if (!query().trim())
          return (
            <view class="flex-col">
              {groups.map(({ ids }, group) => () =>
                ids
                  .filter((id) => visible(id) && present(id))
                  .map((id, index) => item(id, group > 0 && index === 0)),
              )}
            </view>
          );
        const { ids, rows } = found();
        if (!ids.length && !rows.length)
          return <view class="text-body text-muted p-3">{t("settings-search-empty")}</view>;
        return (
          <view class="flex-col">
            {ids.map((id) => item(id))}
            {rows.map((row) => item(row.id, false, row))}
          </view>
        );
      }}
    </Sidebar>
  );
}
