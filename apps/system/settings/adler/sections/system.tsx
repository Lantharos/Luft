import { loading } from "../connections/common";
import { app, apps, feed, post, createMemo, createSignal, textScale, type Child } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, IconButton, Switch, TextField, t } from "@luft/porcelain";
import { change, heading, read, row, toggle } from "../controls";
import { about, Diagnostics, rename } from "../system/diagnostics";
import { currentWallpaper } from "../visual/desktop";
import { appIcon, AppRow, chooseApp } from "./apps";
import { computer, empty, setDialog, type Choice } from "./shared";

function Monitor() {
  const path = createMemo(currentWallpaper);
  return (
    <view class="flex-col items-center shrink-0">
      <view class="w-[124px] h-[78px] p-1 rounded-[9px] bg-black" style={{ boxShadow: { y: 2, blur: 6, color: "#00000035" } }}>
        {() =>
          path() ? (
            <image class="w-full h-full rounded-[6px]" src={path()!} fit="cover" />
          ) : (
            <view class="grow items-center justify-center">
              <Icon name="monitor" size={30} color="#ffffff" />
            </view>
          )
        }
      </view>
      <view class="w-5 h-2.5 bg-muted opacity-70" />
      <view class="w-12 h-[3px] rounded-full bg-muted" />
    </view>
  );
}

function caption(icon: string, label: string, arrow = false) {
  return (
    <view class="items-center gap-2">
      <Icon name={icon} size={15} color={colors.muted} />
      <view class="grow min-w-0 truncate text-[13px] text-muted">{label}</view>
      {arrow && <Icon name="chevron-right" size={14} color={colors.muted} />}
    </view>
  );
}

function specification(icon: string, label: string, value: Child, grow = 1) {
  return (
    <view class="w-0 flex-col gap-2.5 bg-raised rounded-[20px] p-4" style={{ grow, minWidth: grow > 1 ? 210 : 144 }}>
      {caption(icon, t(label))}
      {value}
    </view>
  );
}

export function System() {
  const { name, os, cpu, memory, storage, preview } = computer();
  const display = () => about()?.deviceName || name;
  const [wide, setWide] = createSignal(false);
  return (
    <>
      <view
        class="items-center gap-5 p-6 mb-2 bg-raised rounded-[22px]"
        onLayout={(width) => setWide(width >= 460 * textScale())}
      >
        <view class="grow min-w-0 flex-col gap-1.5">
          <view class="size-[52px] items-center justify-center rounded-[16px] bg-selected mb-2">
            <Icon name="laptop" size={30} />
          </view>
          <view class="text-[28px] font-semibold truncate">{display}</view>
          <view class="text-sm text-muted truncate">{os}</view>
          {!preview && (
            <view class="pt-1">
              <Button label={t("settings-about-rename")} onClick={() => rename(display())} />
            </view>
          )}
        </view>
        {() => wide() && <Monitor />}
      </view>
      <view class="flex-wrap gap-2 mb-2">
        {cpu && specification("cpu", "settings-about-processor", <view class="text-[17px] font-semibold">{cpu}</view>, 3)}
        {memory &&
          specification(
            "memory-stick",
            "settings-about-memory",
            <view class="text-[22px] font-semibold tabular-nums">{memory}</view>,
          )}
        {() =>
          about()?.graphics?.map((item) =>
            specification("microchip", "settings-about-graphics", <view class="text-[17px] font-semibold">{item}</view>, 2),
          )
        }
      </view>
      {storage && (
        <view class="mb-3">
          {specification(
            "hard-drive",
            "settings-about-storage",
            <>
              <view class="items-center gap-2 flex-wrap">
                <view class="text-[22px] font-semibold tabular-nums">{storage.free}</view>
                <view class="text-sm text-muted">{t("settings-system-storage-of", { total: storage.size })}</view>
              </view>
              <view class="h-2 rounded-full bg-recess overflow-hidden">
                <view class="bg-muted rounded-full" style={{ width: `${storage.used * 100}%` }} />
              </view>
            </>,
          )}
        </view>
      )}
      {toggle("drives.mount-internal", "settings-about-mount-internal")}
      {!preview && <Diagnostics />}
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

export function Apps() {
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
      {toggle("luft.reopen-apps", "settings-apps-reopen")}
      {!computer().hidden.some((id) => id.split("/").pop() === "defaults") && (
        <>
          {heading("settings-apps-defaults")}
          <Defaults />
        </>
      )}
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
      <view class="flex-wrap gap-2" onLayout={(value) => resize(value)}>
        {data.map(({ key, current, options }) => {
          const label = t("settings-apps-" + key);
          const active = options.find((item) => item.id === current);
          const open = () => chooseApp(label, options, current, (id) => post("settings.default", { key, id }));
          return (
            <view
              class="flex-col rounded-[20px] bg-raised gap-2.5 p-4"
              style={() => ({
                width: Math.max(0, Math.floor((width() + 8) / columns()) - 8),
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
