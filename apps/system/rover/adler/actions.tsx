import { appActions, OpenInMenu } from "./connections/apps.tsx";
import { Conflict, conflict } from "./files/progress.tsx";
import { customize } from "./navigation/look.tsx";
import { pins } from "./navigation/address.tsx";
import { post, createSubmenu, createMemo, createSignal, onCleanup, type Key } from "@lantharos/adler";
import { Button, Dialog, Icon, IconButton, TextField, colors, focusSearch, t } from "@luft/porcelain";
import { connectionItems, isCloudDocument } from "./connections/index.tsx";
import { openServer } from "./navigation/server.tsx";
import { RenameMany } from "./files/rename.tsx";
import { Compress, Permissions } from "./files/edits.tsx";
import { fileColor, folderColor } from "./listing/types.ts";
import { Art, Inspect, Multiple, Drive } from "./art.tsx";
import type { Tabs } from "./navigation/tabs.tsx";
import type { Browser } from "./model.ts";
import type { DialogState } from "./files/state.ts";

const ctrl = t("rover-key-ctrl");
const alt = t("rover-key-alt");
const shift = t("rover-key-shift");

export interface Item {
  label: string;
  icon: string;
  run: () => void;
  hint?: string;
  openIn?: string;
  submenu?: "back" | "next";
  divider?: boolean;
}

function commands(
  app: Browser,
  tabs: Tabs | undefined,
  toolbar: boolean,
  openApps: () => void,
): { items: Item[]; trash?: Item } {
  const entries = toolbar ? [] : app.selectedEntries();
  if (entries.some(isCloudDocument)) return { items: connectionItems(app, entries) };
  const items: Item[] = [];
  let trashLabel: string | undefined;
  let groupStart = 0;
  const endGroup = () => {
    if (items.length === groupStart) return;
    items[groupStart]!.divider = true;
    groupStart = items.length;
  };
  const add = (label: string, icon: string, run: () => void, hint?: string) =>
    items.push({ label: t(label), icon, run, hint });
  if (!entries.length) {
    if (app.canUndo()) add("ui-edit-undo", "undo-2", app.undo, `${ctrl}+Z`);
    if (app.canRedo()) add("ui-edit-redo", "redo-2", app.redo, `${ctrl}+${shift}+Z`);
  }
  endGroup();
  if (app.location() === "trash:///") {
    if (entries.length) {
      add("rover-trash-restore", "archive-restore", app.recover);
      trashLabel = t("rover-menu-delete-permanently");
    } else if (app.folder()?.entries.length) {
      add("rover-empty-trash", "trash", () =>
        app.ask({ type: "empty", uris: app.folder()!.entries.map((e) => e.uri) }),
      );
    }
  } else if (!app.inTrash()) {
    if (!app.virtual() && !entries.length) {
      add("rover-new-folder", "folder-plus", () => app.create("folder"), `${ctrl}+${shift}+N`);
      add("rover-new-file", "file-plus", () => app.create("file"));
    }
    if (entries.length === 1) {
      const entry = entries[0]!;
      add("rover-open", entry.directory ? "folder-open" : "external-link", () => app.activate(entry), "↵");
      if (entry.directory && !entry.locked && tabs) add("rover-menu-open-in-tab", "windows", () => tabs.add(entry));
      if (!entry.directory && !entry.locked && entry.uri.startsWith("file:"))
        items.push({
          label: t("rover-menu-open-in"),
          icon: "app-window",
          openIn: entry.uri,
          submenu: "next",
          run: openApps,
        });
    }
  }
  if (entries.length === 1 && !entries[0]!.directory) add("rover-menu-quick-look", "eye", () => app.inspect(true), "␣");
  endGroup();
  if (!app.inTrash()) {
    if (entries.length) {
      if (!app.virtual()) add("ui-edit-cut", "scissors", () => app.copy(true), `${ctrl}+X`);
      add("ui-edit-copy", "copy", () => app.copy(false), `${ctrl}+C`);
      items.push({
        label: t("rover-menu-copy-paths", { count: entries.length }),
        icon: "copy",
        run: app.copyPaths,
        hint: `${ctrl}+${shift}+C`,
      });
    }
    if (!app.virtual() && app.canPasteFiles()) {
      if (!entries.length) add("ui-edit-paste", "clipboard", app.paste, `${ctrl}+V`);
      else if (entries.length === 1 && entries[0]!.directory && !entries[0]!.locked)
        add("rover-paste-into", "clipboard", () => app.paste(entries[0]!.uri));
    }
    if (!app.virtual() && entries.length) {
      add("rover-menu-duplicate", "copy-plus", app.duplicate, `${ctrl}+${shift}+D`);
      if (entries.length === 1) add("rover-menu-rename", "pencil", app.rename, "F2");
      else if (app.location()?.startsWith("file:")) add("rover-menu-rename-several", "pencil", app.rename, "F2");
      trashLabel = t("rover-menu-move-to-trash");
    }
    endGroup();
    if (entries.length && app.location()?.startsWith("file:")) {
      if (entries.every((e) => e.archive))
        add("rover-menu-extract-here", "archive-restore", () =>
          app.execute({ action: "extract", uris: entries.map((e) => e.uri) }),
        );
      add("rover-menu-compress", "archive", () => app.ask({ type: "compress", entries }));
    }
  }
  if (entries.length) add("rover-menu-properties", "info", () => app.inspect(false), `${alt}+↵`);
  if (!app.virtual() && app.location()?.startsWith("file:")) {
    const selected = entries[0];
    if (!toolbar && !selected) add("rover-menu-search-here", "search", () => focusSearch(true), `${ctrl}+F`);
    if (selected && entries.length === 1 && !selected.locked && !app.places()?.some((p) => p.uri === selected.uri)) {
      const pinned = pins()?.some((p) => p.uri === selected.uri);
      add(pinned ? "rover-menu-remove-from-sidebar" : "rover-menu-add-to-sidebar", "bookmark", () =>
        post("rover.pin", selected.uri),
      );
    }
    if (entries.length && entries.every((e) => e.directory && !e.locked))
      add("rover-menu-change-icon", "palette", () => customize(entries));
    if (!toolbar && (!entries.length || (entries.length === 1 && selected?.directory && !selected.locked))) {
      add("rover-menu-explore-space", "drive-harddisk", () => post("rover.space", selected?.uri ?? app.location()));
      add(selected ? "rover-menu-open-in-terminal" : "rover-menu-terminal-here", "terminal", () =>
        post("rover.terminal", selected?.uri ?? app.location()),
      );
      if (!selected && app.location() !== "file:///")
        add("rover-menu-properties", "info", () => post("rover.placeInfo", app.location()));
    }
  }
  endGroup();
  if (!app.inTrash()) items.push(...appActions(entries));
  endGroup();
  items.push(...connectionItems(app, entries));
  if (toolbar) add("rover-connect-to-server", "network-server", openServer);
  endGroup();
  if (!toolbar && !entries.length) {
    add("rover-more-refresh", "refresh-cw", app.reload, "F5");
    endGroup();
  }
  const trash = trashLabel
    ? { label: trashLabel, icon: "trash", run: app.remove, hint: t("rover-key-delete"), divider: true }
    : undefined;
  return { items, trash };
}

export function sortItems(
  app: Pick<Browser, "sort" | "groupBy" | "descending" | "sortBy" | "setGroup" | "reverse">,
  groups: boolean,
  back = false,
): Item[] {
  const fields = ["name", "kind", "modified", "size"] as const;
  return [
    ...fields.map((field) => ({
      label: t("rover-sort-" + field),
      divider: back && field === "name",
      icon: app.sort() === field ? "check" : "",
      run: () => app.sortBy(field),
    })),
    ...(groups
      ? (["none", "kind", "date"] as const).map((value) => ({
          label: t("rover-sort-group-" + value),
          divider: value === "none",
          icon: app.groupBy() === value ? "check" : "",
          run: () => app.setGroup(value),
        }))
      : []),
    ...[false, true].map((value) => ({
      label: t(value ? "rover-sort-descending" : "rover-sort-ascending"),
      divider: !value,
      icon: app.descending() === value ? "check" : "",
      run: () => app.reverse(value),
    })),
  ];
}

function Menu({
  app,
  toolbar,
  tabs,
  choices,
}: {
  app: Browser;
  toolbar?: boolean;
  tabs?: Tabs;
  choices?: () => Item[];
}) {
  const apps = createSubmenu();
  const [sorting, sort] = createSignal(false);
  const [page, show] = createSignal(0);
  function changePage(value: boolean) {
    sort(value);
    pick(-1);
  }
  const items = createMemo<Item[]>(() => {
    if (sorting()) {
      return [
        { label: t("rover-sort"), icon: "go-previous", run: () => changePage(false), submenu: "back" },
        ...sortItems(app, true, true),
      ];
    }
    const { items: result, trash } = choices
      ? { items: choices(), trash: undefined }
      : commands(app, tabs, !!toolbar, apps.open);
    if (!choices && (toolbar || !app.selectedEntries().length))
      result.push(
        {
          divider: !!toolbar,
          icon: "arrow-down-wide-narrow",
          label: t("rover-sort"),
          run: () => changePage(true),
          submenu: "next",
        },
        {
          icon: app.hidden() ? "check" : "view-reveal",
          label: t("rover-more-show-hidden"),
          run: () => app.showHidden(!app.hidden()),
          hint: `${ctrl}+H`,
        },
      );
    const limit = 11;
    if (result.length <= limit) return trash ? [...result, trash] : result;
    const start = page() ? 1 + page() * (limit - 2) : 0;
    const capacity = start ? limit - 1 : limit;
    const more = result.length > start + capacity;
    const shown = result.slice(start, start + capacity - (more ? 1 : 0));
    const turn = (step: number) => {
      show(page() + step);
      pick(-1);
    };
    if (start) {
      if (shown[0]) shown[0].divider = true;
      shown.unshift({ label: t("ui-dialog-back"), icon: "go-previous", submenu: "back", run: () => turn(-1) });
    }
    if (more) shown.push({ label: t("rover-menu-more"), icon: "ellipsis", submenu: "next", run: () => turn(1) });
    if (!start && trash) shown.push(trash);
    return shown;
  });
  const showZoom = () => toolbar && tabs && !sorting() && !page() && !app.list() && !tabs.columns() && !app.searching();
  const [highlight, pick] = createSignal(-1);
  const close = () => app.setMenu(null);
  function activate(item: Item) {
    if (!item.submenu) close();
    item.run();
  }
  function key(event: Key) {
    if (apps.visible() && (event.key === "Left" || event.key === "Escape")) return apps.close();
    if (event.key === "Escape") return close();
    if (event.ctrl && tabs && showZoom()) return tabs.zoomKey(event.key);
    if (event.key === "Left" && sorting()) return changePage(false);
    if (event.key === "Left" && page() > 0) return items()[0]?.run();
    if (event.key === "Up" || event.key === "Down") apps.close();
    if (event.key === "Up") pick(highlight() <= 0 ? items().length - 1 : highlight() - 1);
    if (event.key === "Down") pick((highlight() + 1) % items().length);
    const item = items()[highlight()];
    if (item?.openIn && (event.key === "Right" || event.key === "Return" || event.key === "KP_Enter"))
      return apps.open(true);
    if (event.key === "Right" && item?.submenu === "next") return item.run();
    if (item && (event.key === "Return" || event.key === "KP_Enter")) activate(item);
  }
  return (
    <popup
      side="bottom"
      align={toolbar ? "end" : "start"}
      gap={toolbar ? 6 : 0}
      onClose={close}
      onKey={key}
      class="w-[266px] flex-col p-1.5 rounded-[15px] bg-toolbar text-text"
      style={{ borderWidth: 1, borderColor: colors.line }}
    >
      {() =>
        items().map((item, i) => (
          <>
            {i > 0 && item.divider && <view class="h-px mx-2 my-1 bg-line shrink-0" />}
            <view
              class="h-[34px] shrink-0 items-center px-2.5 gap-2.5 rounded-[9px] hover:bg-hover"
              style={() => ({ background: highlight() === i ? colors.selected : undefined })}
              accessibility={{ role: "menuitem", label: item.label }}
              onHover={(over) => {
                if (item.openIn) apps.hover(over);
                else if (over) apps.close();
                if (over) pick(i);
              }}
              onClick={() => activate(item)}
            >
              {item.icon ? <Icon name={item.icon} size={15} /> : <view class="w-[15px]" />}
              <view class="grow min-w-0 text-sm truncate">{item.label}</view>
              {item.submenu === "next" && <Icon name="go-next" size={13} color={colors.muted} />}
              {item.openIn && (() => apps.visible() && <OpenInMenu uri={item.openIn!} browser={app} submenu={apps} />)}
              {item.hint && <view class="text-muted text-[12px]">{item.hint}</view>}
            </view>
          </>
        ))
      }
      {() =>
        tabs &&
        showZoom() && (
          <view class="h-[38px] items-center pl-2.5 pr-1 gap-2.5">
            <Icon name="view-grid" size={15} />
            <view class="grow min-w-0 text-sm truncate">{t("rover-more-icon-size")}</view>
            <view class="items-center">
              <IconButton
                icon="minus"
                size={15}
                label={t("rover-more-smaller-icons")}
                disabled={tabs.smallest}
                onClick={() => tabs.zoom(-1)}
              />
              <IconButton
                icon="plus"
                size={15}
                label={t("rover-more-larger-icons")}
                disabled={tabs.largest}
                onClick={() => tabs.zoom(1)}
              />
            </view>
          </view>
        )
      }
    </popup>
  );
}

export function ActionsMenu({ app, tabs }: { app: Browser; tabs?: Tabs }) {
  return (
    <view class="items-center justify-center">
      <IconButton
        icon="ellipsis"
        label={t("rover-more")}
        disabled={() => !!app.busy()}
        selected={() => app.menu() === "toolbar"}
        onClick={() => app.setMenu(app.menu() === "toolbar" ? null : "toolbar")}
      />
      {() => app.menu() === "toolbar" && <Menu app={app} tabs={tabs} toolbar />}
    </view>
  );
}

export function ContextMenu({
  app,
  id,
  point,
  choices,
  tabs,
}: {
  app: Browser;
  tabs?: Tabs;
  id: string;
  point: () => [number, number];
  choices?: () => Item[];
}) {
  onCleanup(() => {
    if (app.menu() === id) app.setMenu(null);
  });
  return () => {
    if (app.menu() !== id) return;
    const [x, y] = point();
    return (
      <view class="absolute w-px h-px" style={{ inset: [y, null, null, x] }}>
        <Menu app={app} tabs={tabs} choices={choices} />
      </view>
    );
  };
}

function Name({ app, edit }: { app: Browser; edit: Extract<DialogState, { type: "file" | "folder" | "rename" }> }) {
  const original = edit.type === "rename" ? edit.item.name : "";
  const [value, setValue] = createSignal(original || t("rover-default-" + edit.type + "-name"));
  const title = t(edit.type === "rename" ? "rover-menu-rename" : "rover-new-" + edit.type);
  const confirm = edit.type === "rename" ? t("rover-rename-confirm") : t("rover-create");
  const invalid = () =>
    !value().trim() || value() === original || [".", ".."].includes(value()) || value().includes("/");
  function submit() {
    if (invalid()) return;
    if (edit.type === "rename") app.execute({ action: "rename", uri: edit.item.uri, name: value() });
    else app.execute({ action: edit.type, name: value() });
  }
  return (
    <Dialog
      title={title}
      onClose={app.close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={app.close} />
          <Button label={confirm} primary onClick={submit} disabled={invalid} />
        </>
      }
    >
      <view class="items-center gap-3">
        <view class="size-11 shrink-0 items-center justify-center">
          {edit.type === "rename" ? (
            <Art entry={edit.item} app={app} size={36} height={44} />
          ) : (
            <Icon
              name={edit.type === "folder" ? "folder" : "text-x-generic"}
              color={edit.type === "folder" ? folderColor : fileColor}
              size={36}
            />
          )}
        </view>
        <TextField
          label={title}
          value={value}
          onChange={setValue}
          autoFocus
          selectAll
          onSubmit={submit}
          onCancel={app.close}
        />
      </view>
    </Dialog>
  );
}

export function FileDialogs({ app }: { app: Browser }) {
  return () => {
    if (conflict()) return <Conflict app={app} op={conflict()!} />;
    const state = app.dialog();
    if (!state) return;
    if (state.type === "renameMany") return <RenameMany app={app} entries={state.entries} />;
    if (state.type === "compress") return <Compress app={app} edit={state} />;
    if (state.type === "permissions") return <Permissions app={app} edit={state} />;
    if (state.type === "multiple") return <Multiple app={app} entries={state.entries} />;
    if (state.type === "drive") return <Drive app={app} drive={state.drive} />;
    if (state.type === "inspect") return <Inspect app={app} entry={state.entry} preview={state.preview} />;
    if (state.type === "error")
      return (
        <Dialog
          title={t("rover-operation-failed")}
          onClose={app.close}
          actions={<Button label={t("ui-dialog-close")} onClick={app.close} />}
        >
          <view class="text-sm">{state.message.startsWith("rover-") ? t(state.message) : state.message}</view>
        </Dialog>
      );
    if (state.type === "empty")
      return (
        <Dialog
          title={t("rover-delete-forever-title", { count: state.uris.length })}
          onClose={app.close}
          actions={
            <>
              <Button label={t("ui-dialog-cancel")} onClick={app.close} />
              <Button
                label={t("rover-delete-forever-confirm")}
                destructive
                onClick={() => app.execute({ action: "empty", uris: state.uris })}
              />
            </>
          }
        >
          <view class="text-sm">{t("rover-delete-forever-description")}</view>
        </Dialog>
      );
    return <Name app={app} edit={state} />;
  };
}
