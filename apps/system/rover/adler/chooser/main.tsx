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
  IconButton,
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
import { sortItems } from "../actions.tsx";
import { PickerSidebar } from "./sidebar.tsx";
import { ChooserBar } from "./bar.tsx";
import { driveDialog } from "../navigation/sidebar.tsx";
import { PickerMenu } from "./menu.tsx";
import { locationBar } from "./location.tsx";
import { Listing, layout } from "./listing.tsx";

type Item = Entry & { mimeType: string | null };
export interface Config {
  files: string[];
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
  const [mode, show] = createSignal<"create" | "replace" | "error" | null>(null);
  const [newFolder, setFolder] = createSignal("");
  const [filter, setFilter] = createSignal(config.filter ?? (config.filters.length ? 0 : null));
  const [selected, select] = createSignal(new Set<string>());
  const { view, grid, controls, order, zoom } = layout(() => folder()?.uri === "recent:///");
  const [details, setDetails] = createSignal(false);
  const [compact, setCompact] = createSignal(false);
  const toggleDetails = () => setDetails((value) => !value);
  const [cursor, point] = createSignal(-1);
  const [preview, inspect] = createSignal<number | null>(null);
  const location = () => folder()?.uri;
  const save = config.mode === "save";
  const directory = config.directory || config.mode === "save_files";
  const matchers = config.filters.map(filterMatcher);
  const filtered = createMemo(() => {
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
  const ordered = createMemo(() => order.order(filtered()));
  const grouped = createMemo(() => order.grouped(ordered(), view() === "list"));
  const rows = createMemo(() => grouped().entries);
  const chosen = createMemo(() => rows().filter((e) => selected().has(e.uri)));
  const enter = () => chosen().length === 1 && chosen()[0]!.directory && !directory;
  const disabled = () =>
    !folder() ||
    (!enter() && (save ? !name().trim() : !directory && !chosen().length)) ||
    (location() === "recent:///"
      ? !chosen().length
      : config.mode !== "open" && !folder()?.writable && !chosen().some((e) => e.directory));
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
  let anchor: Entry | undefined;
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
    filtered();
    select(new Set());
    point(-1);
    anchor = undefined;
    last = 0;
  });
  let previous: Entry[] = [];
  createEffect(() => {
    const entries = rows();
    const current = previous[untrack(cursor)];
    previous = entries;
    if (current) point(entries.indexOf(current));
    last = 0;
  });
  function pick(i: number, ctrl = false, shift = false) {
    const entry = rows()[i];
    if (!entry || (directory && !entry.directory)) return;
    const multi = config.multiple && !save;
    focusSearch(false);
    const start = multi && shift && anchor ? rows().indexOf(anchor) : -1;
    if (start >= 0) {
      select(
        new Set(
          rows()
            .slice(Math.min(i, start), Math.max(i, start) + 1)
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
      anchor = entry;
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
  const bar = locationBar({ folder, hidden, visit, up });
  return (
    <Shell
      locationBar
      closeOnly
      sidebar={
        <PickerSidebar
          places={places}
          location={location}
          query={query}
          search={search}
          visit={visit}
          pin={directory ? undefined : (uri) => command("pin", { uri, filter: filter() })}
        />
      }
      leading={bar.leading}
      title={bar.title}
      actions={
        <>
          {controls}
          {() => (
            <PickerMenu
              icon={order.descending() ? "arrow-down-wide-narrow" : "arrow-up-narrow-wide"}
              label={t("rover-sort")}
              items={() => sortItems(order, view() === "list")}
            />
          )}
          <IconButton
            icon="folder-new"
            label={t("rover-new-folder")}
            disabled={() => !folder()?.writable}
            onClick={startCreate}
          />
          <IconButton icon="sidebar-show-right" label={t("rover-details")} selected={details} onClick={toggleDetails} />
          <PickerMenu
            icon="ellipsis"
            label={t("rover-more")}
            items={() => [
              {
                label: t("rover-more-show-hidden"),
                icon: hidden() ? "check" : "view-reveal",
                run: () => toggle(!hidden()),
                hint: t("rover-key-ctrl") + "+H",
              },
              ...(view() === "grid"
                ? [
                    { label: t("rover-more-smaller-icons"), icon: "minus", run: () => zoom(-1) },
                    { label: t("rover-more-larger-icons"), icon: "plus", run: () => zoom(1) },
                  ]
                : []),
              ...(rows().length ? [{ label: t("rover-menu-quick-look"), icon: "eye", run: quickLook }] : []),
              {
                divider: true,
                label: t("rover-more-go-to-location"),
                icon: "square-pen",
                run: () => bar.start(),
                hint: t("rover-key-ctrl") + "+L",
              },
              {
                label: t("rover-more-refresh"),
                icon: "refresh-cw",
                run: () => {
                  const uri = location();
                  if (uri) visit(uri);
                },
                hint: "F5",
              },
            ]}
          />
        </>
      }
      overlay={
        <>
          {overlay}
          {driveDialog}
        </>
      }
    >
      <view class="grow min-h-0 overflow-hidden" onLayout={(width) => setCompact(width < 590)}>
        <Listing
          folder={folder}
          rows={rows}
          order={order}
          sections={() => grouped().sections}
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
          searching={() => !!query()}
          clear={() => search("")}
          create={startCreate}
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
      <ChooserBar
        config={config}
        folder={folder}
        count={() => chosen().length}
        name={name}
        rename={(value) => {
          select(new Set());
          rename(value);
        }}
        filter={filter}
        setFilter={setFilter}
        action={action}
        accept={accept}
        disabled={disabled}
      />
    </Shell>
  );
}
