import {
  createEffect,
  createMemo,
  createSignal,
  feed,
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
  sidebarOpen,
  enter as entrance,
  colors,
  dialogOpen,
  focusSearch,
  textFocused,
  t,
} from "@luft/porcelain";
import { completeName, filterMatcher } from "../../src/lib/file-manager/chooser-filter.ts";
import type { Place, Entry } from "../model.ts";
import { Inspect, Inspector } from "../art.tsx";
import { Location } from "./location.tsx";
import { Listing, layout } from "./listing.tsx";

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
export interface Folder {
  trail: Place[];
  entries: Item[];
  path: string;
  uri: string;
  parent: Place | null;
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
  const { view, grid, controls } = layout();
  const [details, setDetails] = createSignal(false);
  const [compact, setCompact] = createSignal(false);
  const toggleDetails = () => setDetails((value) => !value);
  const [cursor, point] = createSignal(-1);
  const [preview, inspect] = createSignal<number | null>(null);
  const location = () => folder()?.uri;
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
  const close = () => {
    inspect(null);
    show(null);
  };
  const command = (action: string, payload: object = {}) => post("chooser", { action, ...payload });
  function visit(uri: string) {
    focusSearch(false);
    command("visit", { uri });
  }
  function up() {
    const parent = folder()?.parent;
    if (parent) visit(parent.uri);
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
  let anchor = -1;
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
    if (error()) {
      inspect(null);
      show("error");
    }
  });
  createEffect(() => {
    folder();
    search("");
  });
  createEffect(() => {
    rows();
    select(new Set());
    point(-1);
    anchor = -1;
    last = 0;
  });
  function pick(i: number, ctrl = false, shift = false) {
    const entry = rows()[i];
    if (!entry || (directory && !entry.directory)) return;
    const multi = config.multiple && !save;
    focusSearch(false);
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
      const ids =
        multi && ctrl && entry.directory === directory
          ? new Set(
              chosen()
                .filter((e) => e.directory === directory)
                .map((e) => e.uri),
            )
          : new Set<string>();
      if (!ids.delete(entry.uri)) ids.add(entry.uri);
      select(ids);
      anchor = i;
    }
    point(i);
    if (save && !entry.directory) rename(entry.name);
  }
  function click(i: number) {
    const entry = rows()[i]!;
    const now = Date.now();
    if (directory && !entry.directory) return;
    if (cursor() === i && now - last < 400 && !mods.ctrl && !mods.shift) {
      last = 0;
      if (entry.directory) visit(entry.uri);
      else {
        pick(i);
        accept();
      }
      return;
    }
    last = mods.ctrl || mods.shift ? 0 : now;
    pick(i, mods.ctrl, mods.shift);
  }
  function previewAt(index: number) {
    const item = rows()[index];
    if (!item) return;
    if (!save && selected().size <= 1) pick(index);
    inspect(index);
  }
  const quickLook = () => {
    const current = rows()[cursor()];
    const index =
      current && selected().has(current.uri) ? cursor() : rows().findIndex((entry) => selected().has(entry.uri));
    previewAt(Math.max(0, index));
  };
  const startCreate = () => {
    setFolder("");
    show("create");
  };
  onKey((key) => {
    if (dialogOpen() || sidebarOpen()) return;
    const primary = key.ctrl || key.logo;
    if (primary && key.shift && key.key.toLowerCase() === "n" && folder()?.writable) return startCreate();
    if (key.key === "F5" && folder()) return visit(folder()!.uri);
    if (textFocused()) return;
    if (key.key === "Escape") return quit();
    if ((key.key === "Return" || key.key === "KP_Enter") && !key.repeat) {
      const [item] = chosen();
      if (item?.directory && chosen().length === 1) visit(item.uri);
      else accept();
      return;
    }
    if ((key.alt && key.key === "Up") || key.key === "BackSpace") return up();
    if (key.alt && key.key.toLowerCase() === "p") return toggleDetails();
    if (key.alt && key.key === "Down") {
      const item = rows()[cursor()];
      if (item?.directory) visit(item.uri);
    }
    if (primary && key.key === "h") toggle(!hidden());
    if (primary && key.key === "a" && config.multiple && !save)
      select(
        new Set(
          rows()
            .filter((e) => e.directory === directory)
            .map((e) => e.uri),
        ),
      );
  });
  const overlay = () => {
    const index = preview();
    const entry = index === null ? undefined : rows()[index];
    if (entry)
      return (
        <Inspect
          preview
          entry={entry}
          app={{ places: () => places, files: rows, selectedIndex: () => preview() ?? -1, close, previewAt }}
        />
      );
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
      actions={
        <>
          {controls}
          <view class="w-1" />
          <IconButton icon="sidebar-show-right" label={t("rover-details")} selected={details} onClick={toggleDetails} />
          <IconButton
            icon="eye"
            label={t("rover-menu-quick-look")}
            disabled={() => !rows().length}
            onClick={quickLook}
          />
          <IconButton
            icon="folder-new"
            label={t("rover-new-folder")}
            disabled={() => !folder()?.writable}
            onClick={startCreate}
          />
        </>
      }
      overlay={overlay}
    >
      <Location folder={folder} hidden={hidden} visit={visit} up={up} />
      <view class="grow min-h-0 overflow-hidden" onLayout={(width) => setCompact(width < 590)}>
        <Listing
          folder={folder}
          rows={rows}
          location={location}
          places={() => places}
          view={view}
          grid={grid}
          hidden={hidden}
          onlyFolders={directory}
          cursor={cursor}
          selected={selected}
          click={click}
          pick={pick}
          visit={visit}
          up={up}
          preview={quickLook}
          empty={() => t(query() ? "rover-empty-no-matches-title" : "rover-empty-folder-title")}
        />

        {() =>
          details() && (
            <view
              class="shrink-0"
              style={() => ({
                ...entrance(14),
                background: colors.surface,
                ...(compact() ? { position: "absolute", inset: [0, 0, 0, null] } : {}),
              })}
            >
              <Inspector
                app={{
                  current: () => folder()?.trail.at(-1),
                  folder: () => ({ path: folder()?.trail ?? [] }),
                  files: rows,
                  places: () => places,
                  selectedEntries: chosen,
                  inspect: quickLook,
                  revealIn: visit,
                }}
              />
            </view>
          )
        }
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
