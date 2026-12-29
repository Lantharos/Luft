import {
  createEffect,
  createMemo,
  createSignal,
  feed,
  For,
  onKey,
  onModifiers,
  post,
  quit,
  untrack,
} from "@lantharos/adler";
import {
  Button,
  Dialog,
  Icon,
  IconButton,
  NavItem,
  Scroll,
  Sidebar,
  SidebarItem,
  Shell,
  TextField,
  colors,
  dialogOpen,
  focusSearch,
  textFocused,
  t,
} from "@luft/porcelain";
import { completeName, filterMatcher } from "../../src/lib/file-manager/chooser-filter.ts";
import type { Place, Entry } from "../model.ts";

type Item = Entry & { mimeType: string | null };
interface Config {
  mode: "open" | "save" | "save_files";
  title: string;
  directory: boolean;
  multiple: boolean;
  acceptLabel: string;
  currentName: string | null;
  filters: { name: string; patterns: string[]; mimeTypes: string[] }[];
  filter: number | null;
}
interface Folder {
  entries: Item[];
  path: string;
  uri: string;
  parent: string | null;
  writable: boolean;
}

export function Main() {
  const request = feed<[Config, Place[]]>("chooser.config");
  return (
    <view class="w-full h-full">
      {() => {
        const data = request();
        return data && untrack(() => picker(...data));
      }}
    </view>
  );
}

function picker(config: Config, places: Place[]) {
  const folder = feed<Folder>("chooser.folder");
  const finished = feed<boolean>("chooser.finished");
  const collision = feed<string[]>("chooser.replace");
  const error = feed<string>("chooser.error");
  const [query, search] = createSignal("");
  const [name, rename] = createSignal(config.currentName ?? "");
  const [hidden, toggle] = createSignal(false);
  const [mode, show] = createSignal<"create" | "replace" | "filter" | "error" | null>(null);
  const [newFolder, setFolder] = createSignal("");
  const [filter, setFilter] = createSignal(config.filter ?? (config.filters.length ? 0 : null));
  const [selected, select] = createSignal(new Set<string>());
  const [offset, scroll] = createSignal(0);
  const [height, resize] = createSignal(0);
  const save = config.mode === "save";
  const directory = config.directory || config.mode === "save_files";
  const matchers = config.filters.map(filterMatcher);
  const rows = createMemo(() => {
    const needle = query().trim().toLowerCase(),
      index = filter(),
      all = hidden();
    return (folder()?.entries ?? []).filter(
      (e) =>
        (all || !e.hidden) &&
        (!needle || e.name.toLowerCase().includes(needle)) &&
        (index === null || matchers[index]!({ name: e.name, isDir: e.directory, mimeType: e.mimeType })),
    );
  });
  const chosen = createMemo(() => rows().filter((e) => selected().has(e.uri)));
  const enter = () => chosen().length === 1 && chosen()[0]!.directory && !directory;
  const disabled = () =>
    !folder() ||
    (!enter() && (save ? !name().trim() : !directory && !chosen().length)) ||
    (config.mode !== "open" && !folder()?.writable && !chosen().some((e) => e.directory));
  const close = () => show(null);
  const command = (action: string, payload: object = {}) => post("chooser", { action, ...payload });
  function visit(uri: string) {
    focusSearch(false);
    command("visit", { uri });
  }
  function up() {
    const parent = folder()?.parent;
    if (parent) visit(parent);
  }
  function accept() {
    if (disabled()) return;
    if (enter()) return visit(chosen()[0]!.uri);
    const typed = name().trim(),
      index = filter();
    const completed = index === null ? typed : completeName(typed, config.filters[index]!, config.filters);
    command("accept", { uris: chosen().map((e) => e.uri), typed, completed, filter: index });
  }
  function create() {
    if (newFolder().trim()) {
      command("create", { name: newFolder().trim() });
      close();
    }
  }
  const action =
    config.acceptLabel.replace(/_(?=.)/g, "") ||
    t(save ? "rover-chooser-save" : directory ? "rover-chooser-select" : "rover-open");
  const title =
    config.title ||
    t(save ? "rover-chooser-save-as" : directory ? "rover-chooser-pick-folder" : "rover-chooser-pick-file");
  const row = 44;
  let anchor = -1,
    cursor = -1;
  let last = 0;
  let mods = { ctrl: false, shift: false };
  onModifiers((value) => (mods = value));
  createEffect(() => {
    if (finished()) quit();
  });
  createEffect(() => {
    if (collision()) show("replace");
  });
  createEffect(() => {
    if (error()) show("error");
  });
  createEffect(() => {
    folder();
    search("");
    rename(config.currentName ?? "");
  });
  createEffect(() => {
    rows();
    select(new Set());
    scroll(0);
    anchor = cursor = -1;
    last = 0;
  });
  function pick(i: number, ctrl = false, shift = false) {
    const entry = rows()[i];
    if (!entry || (directory && !entry.directory)) return;
    const multi = config.multiple && !save;
    if (multi && shift && anchor >= 0) {
      select(
        new Set(
          rows()
            .slice(Math.min(i, anchor), Math.max(i, anchor) + 1)
            .filter((e) => e.directory === directory)
            .map((e) => e.uri),
        ),
      );
    } else {
      const ids = multi && ctrl ? new Set(selected()) : new Set<string>();
      if (!ids.delete(entry.uri)) ids.add(entry.uri);
      select(ids);
      anchor = i;
    }
    cursor = i;
    if (save && !entry.directory) rename(entry.name);
  }
  function click(i: number) {
    const entry = rows()[i]!;
    const now = Date.now();
    if (cursor === i && now - last < 400 && !mods.ctrl && !mods.shift) {
      last = 0;
      if (entry.directory) visit(entry.uri);
      else accept();
      return;
    }
    last = now;
    pick(i, mods.ctrl, mods.shift);
  }
  onKey((key) => {
    if (dialogOpen()) return;
    if (key.ctrl && key.shift && key.key.toLowerCase() === "n" && folder()?.writable) {
      setFolder("");
      show("create");
      return;
    }
    if (textFocused()) return;
    if (key.key === "Escape") return quit();
    if (key.key === "Return" && !key.repeat) return accept();
    if (key.alt && key.key === "Up") return up();
    if (key.ctrl && key.key === "h") toggle(!hidden());
    if (key.ctrl && key.key === "a" && config.multiple)
      select(
        new Set(
          rows()
            .filter((e) => e.directory === directory)
            .map((e) => e.uri),
        ),
      );
    if (key.key === "Down" || key.key === "Up") {
      const i = Math.max(0, Math.min(rows().length - 1, cursor + (key.key === "Up" ? -1 : 1)));
      pick(i, false, key.shift);
      scroll((y) => Math.min(i * row, Math.max(y, (i + 1) * row - height())));
    }
  });
  const first = createMemo(() => Math.floor(offset() / row)),
    end = createMemo(() => Math.ceil((offset() + height()) / row));
  const overlay = () => {
    switch (mode()) {
      case "create":
        return (
          <Dialog
            title={t("rover-new-folder")}
            onClose={close}
            actions={<Button primary label={t("rover-create")} disabled={() => !newFolder().trim()} onClick={create} />}
          >
            <TextField
              autoFocus
              label={t("rover-chooser-name")}
              value={newFolder}
              onChange={setFolder}
              onSubmit={create}
            />
          </Dialog>
        );
      case "replace": {
        const names = collision()!;
        return (
          <Dialog
            title={t("rover-chooser-replace-title", { count: names.length, name: names[0]! })}
            onClose={close}
            actions={
              <>
                <Button label={t("ui-dialog-cancel")} onClick={close} />
                <Button
                  destructive
                  label={t("rover-chooser-replace")}
                  onClick={() => {
                    close();
                    command("replace");
                  }}
                />
              </>
            }
          >
            <view class="text-sm">
              {t("rover-chooser-replace-description", { count: names.length, names: names.join(", ") })}
            </view>
          </Dialog>
        );
      }
      case "filter":
        return (
          <Dialog title={t("rover-chooser-filter")} onClose={close}>
            <Scroll>
              {config.filters.map((item, i) => (
                <NavItem
                  icon="text-x-generic"
                  label={item.name}
                  selected={() => filter() === i}
                  onClick={() => {
                    setFilter(i);
                    close();
                  }}
                />
              ))}
            </Scroll>
          </Dialog>
        );
      case "error":
        return (
          <Dialog title={title} onClose={close}>
            <view class="text-sm">{error}</view>
          </Dialog>
        );
      default:
        return null;
    }
  };
  return (
    <Shell
      sidebar={
        <Sidebar placeholder={t("rover-filter-folder")} value={query} onChange={search}>
          {places.map((p) => (
            <>
              {p.icon === "drive-harddisk" && <view class="grow min-h-3" />}
              <SidebarItem
                icon={p.icon}
                label={
                  p.icon === "user-home"
                    ? t("rover-place-home")
                    : p.icon === "drive-harddisk"
                      ? t("rover-place-computer")
                      : p.name
                }
                selected={() => folder()?.uri === p.uri}
                onClick={() => visit(p.uri)}
              />
            </>
          ))}
        </Sidebar>
      }
      title={<view class="font-semibold truncate text-[19px]">{title}</view>}
      overlay={overlay}
    >
      <view class="items-center mx-5 gap-2 pb-3 shrink-0">
        <IconButton icon="arrow-up" label={t("rover-toolbar-parent")} disabled={() => !folder()?.parent} onClick={up} />
        <view class="grow min-w-0 truncate text-sm text-muted">{() => folder()?.path}</view>
        <IconButton
          icon="folder-new"
          label={t("rover-new-folder")}
          disabled={() => !folder()?.writable}
          onClick={() => {
            setFolder("");
            show("create");
          }}
        />
      </view>
      <view
        class="flex-col grow min-h-0 mx-5 overflow-hidden"
        onLayout={(_, h) => resize(h)}
        onScroll={(dy) => scroll((y) => Math.max(0, Math.min(y + dy, rows().length * row - height())))}
      >
        {() =>
          folder() &&
          !rows().length && (
            <view class="grow items-center justify-center text-muted">
              {t(query() ? "rover-empty-no-matches-title" : "rover-empty-folder-title")}
            </view>
          )
        }
        <For
          each={() =>
            rows()
              .slice(first(), end())
              .map((entry, i) => ({ entry, i: first() + i }))
          }
          by={(it) => it.entry}
        >
          {(it) => {
            const e = it().entry;
            return (
              <view
                class="absolute items-center w-full gap-3 px-3 rounded-[11px] hover:bg-hover"
                style={() => ({
                  height: row,
                  y: it().i * row - offset(),
                  background: selected().has(e.uri) ? colors.selected : undefined,
                  opacity: directory && !e.directory ? 0.45 : 1,
                })}
                onClick={() => click(it().i)}
                accessibility={{ role: "button", label: e.name }}
              >
                {e.thumbnail ? (
                  <image src={e.thumbnail} fit="cover" class="size-8 rounded-[6px]" />
                ) : (
                  <Icon name={e.icon} size={26} color={e.directory ? colors.accent : colors.muted} />
                )}
                <view class="grow min-w-0 truncate text-sm">{e.name}</view>
                <view class="text-muted text-[13px]">{e.size}</view>
                {e.directory && <IconButton icon="go-next" label={t("rover-open")} onClick={() => visit(e.uri)} />}
              </view>
            );
          }}
        </For>
      </view>
      <view class="items-center shrink-0 gap-2 p-5">
        <view class="grow min-w-0 flex-col">
          {save ? (
            <TextField
              autoFocus
              selectAll
              value={name}
              onChange={(v) => {
                select(new Set());
                rename(v);
              }}
              label={t("rover-chooser-file-name")}
              placeholder={t("rover-chooser-file-name")}
              onSubmit={accept}
            />
          ) : (
            <view class="text-sm text-muted truncate">
              {() => (chosen().length ? t("rover-chooser-selected", { count: chosen().length }) : null)}
            </view>
          )}
        </view>
        {() =>
          filter() !== null && (
            <view
              class="items-center bg-raised rounded-[11px] px-3 h-9 gap-2"
              style={{ maxWidth: "27%" }}
              onClick={() => show("filter")}
            >
              <view class="min-w-0 truncate text-sm">{config.filters[filter()!]!.name}</view>
              <Icon name="go-down" size={15} />
            </view>
          )
        }
        <Button label={t("ui-dialog-cancel")} onClick={quit} />
        <Button primary label={action} disabled={disabled} onClick={accept} />
      </view>
    </Shell>
  );
}
