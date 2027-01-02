import { createMemo, createSignal } from "@lantharos/adler";
import { apps, feed, post } from "@lantharos/adler/shell";
import {
  AppIcon,
  Button,
  createSelection,
  Dialog,
  Empty,
  Group,
  List,
  Loading,
  NavTile,
  openDialog,
  SearchField,
  Section,
  Sections,
  SelectTile,
  SwitchRow,
  t,
  Tiles,
} from "@lantharos/kontur";
import { change, read, toggleTile } from "../../shared/controls";
import type { Navigation } from "../../pages";
import { computer } from "../../shared/system";
import { grants, showAccess, summary } from "./access";
import { appLeading } from "./choose";
import { Startup } from "./startup";

const SHOWN = 4;
const ROW = 48;

const categories = {
  browser: "globe",
  email: "mail",
  calendar: "calendar",
  music: "music",
  videos: "film",
  photos: "image",
  "text-editor": "file-text",
  files: "folder",
  archives: "archive",
} as const;

interface Handler {
  key: keyof typeof categories;
  current: string | null;
  options: { id: string; label: string }[];
}

function configure(name: string, id: string) {
  const option = (key: string, label: string) => {
    const items = () => read<string[]>(key);
    return (
      <SwitchRow
        label={t(label)}
        checked={() => items().includes(id)}
        onChange={(on) => change({ [key]: on ? [...items(), id] : items().filter((item) => item !== id) })}
      />
    );
  };
  openDialog((close) => (
    <Dialog title={name} onClose={close}>
      <Group>
        {option("luft.favorite-apps", "settings-pinned")}
        {option("luft.floating-apps", "settings-floating")}
        {option("luft.see-through-apps", "settings-see-through")}
      </Group>
    </Dialog>
  ));
}

const installed = createMemo(() =>
  apps()
    .filter(({ launchable }) => launchable)
    .sort((a, b) => a.name.localeCompare(b.name)),
);

function AllApps({ close }: { close: () => void }) {
  const [query, search] = createSignal("");
  const results = createMemo(() => {
    const term = query().trim().toLocaleLowerCase();
    return installed().filter(({ id, name }) => name.toLocaleLowerCase().includes(term) || id.toLocaleLowerCase().includes(term));
  });
  const selection = createSelection(results, ({ id }) => id, { multiple: false });
  return (
    <Dialog title={t("settings-apps-all")} size="medium" onClose={close}>
      <SearchField autoFocus label={t("settings-apps-search")} value={query} onChange={search} />
      <view class="flex-col" style={{ height: 9 * ROW, margin: [0, -10, -8, -10] }}>
        <List
          label={t("settings-apps-all")}
          items={results}
          selection={selection}
          rowHeight={ROW}
          margin={0}
          name={({ name }) => name}
          onOpen={({ id, name }) => configure(name, id + ".desktop")}
          openOnClick
          empty={() => <Empty icon="search" title={t("settings-apps-no-match")} />}
        >
          {(app) => (
            <view class="grow min-w-0 items-center gap-3 px-3">
              <AppIcon src={() => app().icon} size={28} />
              <view class="grow min-w-0 text-label font-medium truncate">{() => app().name}</view>
            </view>
          )}
        </List>
      </view>
    </Dialog>
  );
}

export function Defaults() {
  const handlers = feed<Handler[]>("settings.defaults");
  return () => {
    const data = handlers();
    if (!data) return <Loading label={t("settings-apps-defaults")} />;
    if (!data.length) return <Empty icon="layout-grid" title={t("settings-defaults-empty")} />;
    return (
      <Tiles columns={3} narrowest={200}>
        {data.map(({ key, current, options }) => (
          <SelectTile
            icon={categories[key]}
            label={t("settings-apps-" + key)}
            value={() => current ?? ""}
            options={options.map(({ id, label }) => [id, label] as const)}
            leading={appLeading}
            disabled={computer().preview}
            onChange={(id) => post("settings.default", { key, id })}
          />
        ))}
      </Tiles>
    );
  };
}

function Permissions({ shown }: { shown?: number }) {
  return () => (
    <Tiles>
      {grants()!
        .slice(0, shown)
        .map((app) => (
          <NavTile
            label={app.name}
            leading={<AppIcon src={app.icon} />}
            value={summary(app)}
            onClick={() => showAccess(app)}
          />
        ))}
    </Tiles>
  );
}

export function PermissionsPage() {
  const count = createMemo(() => {
    const list = grants();
    return list && list.length;
  });
  return () => {
    if (count() === undefined) return <Loading label={t("settings-apps-permissions")} />;
    if (count() === null) return <Empty icon="shield-alert" title={t("settings-permissions-unavailable")} />;
    if (!count()) return <Empty icon="shield-check" title={t("settings-permissions-empty")} />;
    return <Permissions />;
  };
}

export function Apps({ visible, open }: Navigation) {
  const more = createMemo(() => (grants()?.length ?? 0) - SHOWN);
  return (
    <Sections>
      {visible("defaults") && (
        <Section title={t("settings-apps-defaults")}>
          <Defaults />
        </Section>
      )}
      {visible("startup") && <Startup seeAll={() => open("startup")} />}
      {() =>
        visible("permissions") &&
        more() > -SHOWN && (
          <Section
            title={t("settings-apps-permissions")}
            action={
              more() > 0 && (
                <Button label={t("settings-more-show", { count: more() })} onClick={() => open("permissions")} />
              )
            }
          >
            <Permissions shown={SHOWN} />
          </Section>
        )
      }
      <Tiles>
        <NavTile
          icon="layout-grid"
          label={t("settings-apps-all")}
          value={() => String(installed().length)}
          onClick={() => openDialog((close) => <AllApps close={close} />)}
        />
        {toggleTile("luft.reopen-apps", "settings-apps-reopen", "history")}
      </Tiles>
    </Sections>
  );
}
