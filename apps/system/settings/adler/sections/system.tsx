import { loading } from "../connections/common";
import { app, apps, feed, post, open as openUri, createMemo, createSignal, textScale, type Child } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, IconButton, Switch, TextField, t } from "@luft/porcelain";
import { change, heading, read, row, toggle } from "../controls";
import { about, Diagnostics, RecentProblems, manageDrives, rename } from "../system/diagnostics";
import { appUpdates, UpdateStatus, updateSchedule } from "../updates/page";
import { NavTile } from "../visual/navigation";
import { tint } from "../visual/tints";
import type { Navigation } from "../pages";
import { caption, more } from "./dashboard";
import { tile } from "../visual/choices";
import { appIcon, AppRow, chooseApp, Startup, Permissions } from "./apps";
import { computer, empty, setDialog, type Choice } from "./shared";

function specification(icon: string, label: string, value: Child, grow = 1, action?: Child) {
  return (
    <view class="w-0 flex-col gap-2.5 bg-raised rounded-[20px] p-4" style={{ grow, minWidth: grow > 1 ? 210 : 115 }}>
      {caption(icon, t(label), false, action)}
      {value}
    </view>
  );
}

export function System({ open, visible }: Navigation): Child {
  const { name, os, cpu, memory, storage, preview } = computer();
  const display = () => about()?.deviceName || name;
  const version = () => {
    const data = about();
    if (!data) return os;
    if (!data.version) return data.system;
    const [release, number] = data.version.split("-nightly.");
    return t("settings-about-version", {
      system: data.system,
      version: number ? t("settings-version-nightly", { release: release!, number }) : data.version,
    });
  };
  const updates = visible("updates");
  const renameLabel = t("settings-about-rename");
  return (
    <>
      <view class="rounded-[22px] bg-raised overflow-hidden flex-wrap">
        <view class="w-0 min-w-[260px] flex-col gap-1.5 p-6" style={{ grow: 1.5 }}>
          <view
            class="size-[52px] items-center justify-center rounded-[16px] mb-3"
            style={() => ({ background: tint("system") })}
          >
            <Icon name="laptop" size={30} color="#ffffff" />
          </view>
          <view class="text-[28px] font-semibold truncate">{display}</view>
          <view class="text-sm text-muted truncate">{version}</view>
          {!preview && (
            <view class="mt-1">
              <view
                class="items-center px-3 h-9 text-sm font-medium rounded-[11px] hover:bg-hover"
                style={{ margin: [0, 0, 0, -12], pressed: { background: colors.selected } }}
                accessibility={{ role: "button", label: renameLabel }}
                onClick={() => rename(display())}
              >
                {renameLabel}
              </view>
            </view>
          )}
        </view>
        {updates && <UpdateStatus />}
      </view>
      <view class="flex-wrap gap-3 mt-3">
        {cpu && specification("cpu", "settings-about-processor", <view class="text-[17px] font-semibold">{cpu}</view>, 3)}
        {memory &&
          specification(
            "memory-stick",
            "settings-about-memory",
            <view class="text-[22px] font-semibold tabular-nums">{memory}</view>,
          )}
        {() =>
          !!about()?.graphics?.length &&
          specification(
            "microchip",
            "settings-about-graphics",
            about()!.graphics.map((item) => <view class="text-[17px] font-semibold">{item}</view>),
            2,
          )
        }
      </view>
      <view class="mt-3 flex-wrap gap-3">
        {storage &&
          specification(
            "hard-drive",
            "settings-about-storage",
            <>
              <view class="items-center gap-2 flex-wrap">
                <view class="text-[22px] font-semibold tabular-nums">{storage.free}</view>
                <view class="text-sm text-muted">{t("settings-system-storage-of", { total: storage.size })}</view>
              </view>
              <view class="h-2 rounded-full bg-selected overflow-hidden">
                <view class="rounded-full" style={{ background: colors.accent, width: `${storage.used * 100}%` }} />
              </view>
            </>,
            4,
            () =>
              !preview &&
              about()?.storage?.manageable && <Button label={t("settings-about-manage-drives")} onClick={manageDrives} />,
          )}
        {!preview && <RecentProblems />}
      </view>
      <view class="mt-5 gap-3 flex-wrap">
        {updates && (
          <NavTile
            icon="refresh-cw"
            title={t("settings-page-update-settings")}
            value={updateSchedule}
            onClick={() => open("updates")}
          />
        )}
        <NavTile
          icon="store"
          value={appUpdates}
          title={t("settings-updates-app-updates")}
          onClick={() => openUri("schelf:updates")}
        />
      </view>
      {more("settings-system-more", () => (
        <>
          {toggle("drives.mount-internal", "settings-about-mount-internal")}
          {!preview && <Diagnostics />}
        </>
      ))}
    </>
  );
}

function configure(name: string, id: string) {
  const option = (key: string, label: string) => {
    const items = () => read<string[]>(key);
    return row(
      t(label),
      <Switch
        label={t(label)}
        checked={() => items().includes(id)}
        onChange={(on) => change({ [key]: on ? [...items(), id] : items().filter((item) => item !== id) })}
      />,
    );
  };
  setDialog(() => () => (
    <Dialog title={name} onClose={() => setDialog(null)}>
      <view class="flex-col">
        {option("luft.favorite-apps", "settings-adler-pinned")}
        {option("luft.floating-apps", "settings-adler-floating")}
        {option("luft.see-through-apps", "settings-see-through")}
      </view>
    </Dialog>
  ));
}

function installedApps() {
  const [query, setQuery] = createSignal("");
  const [offset, setOffset] = createSignal(0);
  const installed = createMemo(() =>
    apps()
      .filter((item) => item.launchable)
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
  const results = createMemo(() => {
    const term = query().trim().toLocaleLowerCase();
    return installed().filter(
      (item) => item.name.toLocaleLowerCase().includes(term) || item.id.toLocaleLowerCase().includes(term),
    );
  });
  const [wide, resize] = createSignal(false);
  const count = 16;
  const start = () => Math.min(offset(), Math.max(0, Math.ceil(results().length / count) - 1) * count);
  return (
    <>
      <view class="items-center gap-2 py-3">
        <view class="grow min-w-0 flex-col">
          <TextField
            label={t("settings-apps-search")}
            value={query}
            leading={<Icon name="search" color={colors.muted} />}
            onChange={(s) => {
              setQuery(s);
              setOffset(0);
            }}
          />
        </view>
        {() =>
          results().length > count && (
            <>
              <IconButton
                icon="chevron-left"
                label={t("settings-cursors-previous")}
                disabled={() => !start()}
                onClick={() => setOffset(start() - count)}
              />
              <view class="text-sm text-muted">{() => start() / count + 1 + " / " + Math.ceil(results().length / count)}</view>
              <IconButton
                icon="chevron-right"
                label={t("settings-cursors-next")}
                disabled={() => start() + count >= results().length}
                onClick={() => setOffset(start() + count)}
              />
            </>
          )
        }
      </view>
      <view class="flex-wrap" onLayout={(width) => resize(width >= 560)}>
        {() =>
          results().length === 0 ? (
            <view class="grow flex-col">{empty("search", "settings-apps-no-match")}</view>
          ) : (
            results()
              .slice(start(), start() + count)
              .map((item) => (
                <view class="flex-col" style={() => ({ width: wide() ? "50%" : "100%" })}>
                  <AppRow icon={item.icon} name={item.name} open={() => configure(item.name, item.id + ".desktop")} />
                </view>
              ))
          )
        }
      </view>
    </>
  );
}

export function Apps({ visible }: Navigation): Child {
  const grants = feed<Record<string, unknown> | null>("settings.grants");
  return (
    <>
      {visible("defaults") && (
        <>
          {heading("settings-apps-defaults")}
          <Defaults />
        </>
      )}
      {heading("settings-apps-startup")}
      {visible("startup") && <Startup inline />}
      <view class="mt-3">{tile("luft.reopen-apps", "settings-apps-reopen", "history")}</view>
      {() =>
        visible("permissions") &&
        !!Object.keys(grants() ?? {}).length && (
          <>
            {heading("settings-apps-permissions")}
            <Permissions inline />
          </>
        )
      }
      {more("settings-page-apps", installedApps)}
    </>
  );
}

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
};

interface Handler {
  key: keyof typeof categories;
  current: string | null;
  options: Choice<string>[];
}
export function Defaults() {
  const handlers = feed<Handler[]>("settings.defaults");
  const [width, resize] = createSignal(0);
  const columns = () => (width() < 370 * textScale() ? 1 : width() < 570 * textScale() ? 2 : 3);
  return () => {
    const data = handlers();
    if (!data) return loading();
    if (!data.length) return empty("layout-grid", "settings-adler-defaults-empty");
    const preview = computer().preview;
    return (
      <view class="flex-wrap gap-3" onLayout={(value) => resize(value)}>
        {data.map(({ key, current, options }) => {
          const label = t("settings-apps-" + key);
          const active = options.find((item) => item.id === current);
          const open = () => chooseApp(label, options, current, (id) => post("settings.default", { key, id }));
          return (
            <view
              class="flex-col rounded-[20px] bg-raised gap-2.5 p-4"
              style={() => ({
                width: Math.max(0, Math.floor((width() + 12) / columns()) - 12),
                hover: preview ? undefined : { background: colors.hover },
              })}
              onClick={preview ? undefined : open}
              accessibility={preview ? undefined : { role: "button", label }}
            >
              {caption(categories[key], label, !preview)}
              <view class="items-center gap-2.5 h-[30px]">
                {active && appIcon(app(active.id).icon, 30)}
                <view class="grow min-w-0 text-[15px] font-medium truncate">
                  {active?.label ?? (preview ? "—" : t("settings-apps-choose"))}
                </view>
              </view>
            </view>
          );
        })}
      </view>
    );
  };
}
