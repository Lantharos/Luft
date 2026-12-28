import { apps, feed, post, createMemo, createSignal } from "@lantharos/adler";
import { Dialog, Spinner, Icon, IconButton, Switch, TextField, t } from "@luft/porcelain";
import { change, heading, read, row, toggle } from "../controls";
import { computer, Feature, info, picker, setDialog, type Choice } from "./shared";

import { about, Diagnostics, rename } from "../system/diagnostics";

export function System() {
  const { name, os, cpu, memory, storage, preview } = computer();
  const display = () => about()?.deviceName || name;
  return (
    <>
      <Feature title={display} icon="monitor" description={os}>
        {!preview && <IconButton label={t("settings-about-rename")} icon="pencil" onClick={() => rename(display())} />}
      </Feature>
      {() => about()?.graphics?.map((item) => info("settings-about-graphics", item))}
      {cpu && info("settings-about-processor", cpu)}
      {memory && info("settings-about-memory", memory)}
      {storage && (
        <>
          {heading("settings-about-storage")}
          <view class="h-3 rounded-full bg-recess my-3 overflow-hidden">
            <view class="bg-accent rounded-full" style={{ width: `${storage.used * 100}%` }} />
          </view>
          <view class="justify-between text-sm text-muted">
            <view>{t("settings-home-free", { free: storage.free })}</view>
            <view>{t("settings-home-total", { total: storage.size })}</view>
          </view>
        </>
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
  const count = 15;
  const start = () => Math.min(offset(), Math.max(0, Math.ceil(results().length / count) - 1) * count);
  return (
    <>
      {toggle("luft.reopen-apps", "settings-apps-reopen")}
      <view class="items-center gap-2 py-3">
        <view class="grow min-w-0 flex-col">
          <TextField
            label={t("settings-apps-search")}
            value={query}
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
      {() =>
        !results().length ? (
          <view class="text-muted py-4">{t("settings-apps-no-match")}</view>
        ) : (
          results()
            .slice(start(), start() + count)
            .map((item) => (
              <view
                class="h-[51px] gap-3 px-2 items-center rounded-[12px] hover:bg-hover"
                onClick={() => configure(item.name, item.id + ".desktop")}
                accessibility={{ role: "button", label: item.name }}
              >
                {item.icon ? <image class="size-8" src={item.icon} /> : <Icon name="layout-grid" size={28} />}
                <view class="grow min-w-0 truncate">{item.name}</view>
                <Icon name="chevron-right" size={15} />
              </view>
            ))
        )
      }
    </>
  );
}

interface Handler {
  key: string;
  current: string | null;
  options: Choice<string>[];
}
export function Defaults() {
  const handlers = feed<Handler[]>("settings.defaults");
  return () => {
    const data = handlers();
    if (!data)
      return (
        <view class="h-20 items-center justify-center">
          <Spinner />
        </view>
      );
    if (data.length === 0) return <view class="py-4 text-muted">{t("settings-apps-no-match")}</view>;
    return data.map(({ key, current, options }) =>
      computer().preview
        ? info("settings-apps-" + key, options.find((item) => item.id === current)?.label ?? "—")
        : picker(
            t("settings-apps-" + key),
            "layout-grid",
            options,
            () => current,
            (id) => post("settings.default", { key, id }),
          ),
    );
  };
}
