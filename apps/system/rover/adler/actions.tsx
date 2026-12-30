import { appActions, OpenInMenu } from "./connections/apps.tsx";
import { Conflict, conflict } from "./files/progress.tsx";
import { customize } from "./navigation/look.tsx";
import { pins } from "./navigation/address.tsx";
import { post, createSubmenu, createMemo, createSignal, onCleanup, type Key } from "@lantharos/adler";
import {
  Button,
  Dialog,
  DialogLayer,
  MenuChevron,
  MenuPopup,
  ToolbarButton,
  Icon,
  IconButton,
  TextField,
  colors,
  focusSearch,
  t,
} from "@luft/kontur";
import { connectionItems, isCloudDocument } from "./connections/index.tsx";
import { openServer } from "./navigation/server.tsx";
import { RenameMany } from "./files/rename.tsx";
import { Compress, Permissions } from "./files/edits.tsx";
import { fileColor, folderColor } from "./listing/types.ts";
import { Drive, Multiple, Properties } from "./details/properties.tsx";
import { QuickLook } from "./details/quicklook.tsx";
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
  divider?: boolean;
}

type Row = Item | (Omit<Item, "run"> & { submenu: string | (() => Row[]) });
type Branch = ReturnType<typeof createSubmenu>;

function commands(app: Browser, tabs: Tabs | undefined, toolbar: boolean): { items: Row[]; trash?: Item } {
  const entries = toolbar ? [] : app.selectedEntries();
  if (entries.some(isCloudDocument)) return { items: connectionItems(app, entries) };
  const items: Row[] = [];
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
      add("rover-empty-trash", "trash", app.emptyTrash);
    }
  } else if (!app.inTrash()) {
    if (!toolbar && !app.virtual() && !entries.length) {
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
          submenu: entry.uri,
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
  if (!entries.length) {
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
): Item[] {
  const fields = ["name", "kind", "modified", "size"] as const;
  return [
    ...fields.map((field) => ({
      label: t("rover-sort-" + field),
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
  parent,
}: {
  app: Browser;
  toolbar?: boolean;
  tabs?: Tabs;
  choices?: () => Row[];
  parent?: Branch;
}) {
  const child = createSubmenu();
  const items = createMemo<Row[]>(() => {
    const { items: result, trash } = choices ? { items: choices(), trash: undefined } : commands(app, tabs, !!toolbar);
    if (!choices && !app.virtual() && (toolbar || !app.selectedEntries().length))
      result.push(
        ...(toolbar
          ? []
          : [
              {
                icon: "arrow-down-wide-narrow",
                label: t("rover-sort"),
                submenu: () => sortItems(app, app.list() && !tabs?.columns()),
              },
            ]),
        {
          divider: !!toolbar,
          icon: app.hidden() ? "check" : "view-reveal",
          label: t("rover-more-show-hidden"),
          run: () => app.showHidden(!app.hidden()),
          hint: `${ctrl}+H`,
        },
      );
    if (result.length > 11) {
      const rest = result.splice(10);
      result.push({ label: t("rover-menu-more"), icon: "ellipsis", submenu: () => rest });
    }
    if (trash) result.push(trash);
    return result;
  });
  const showZoom = () => toolbar && tabs && !app.virtual() && !app.list() && !tabs.columns() && !app.searching();
  const [highlight, pick] = createSignal(parent?.focusFirst() ? 0 : -1);
  const close = () => app.setMenu(null);
  function activate(item: Row, index: number, keyboard = false) {
    if ("submenu" in item) return child.open(index, keyboard);
    close();
    item.run();
  }
  function key(event: Key) {
    if (event.key === "Escape" || event.key === "Left") {
      if (child.active() !== null) return child.close();
      if (parent) return parent.close();
      if (event.key === "Escape") close();
      return;
    }
    if (event.ctrl && tabs && showZoom()) return tabs.zoomKey(event.key);
    if (event.key === "Up" || event.key === "Down") child.close();
    if (event.key === "Up") pick(highlight() <= 0 ? items().length - 1 : highlight() - 1);
    if (event.key === "Down") pick((highlight() + 1) % items().length);
    const item = items()[highlight()];
    if (!item) return;
    if (event.key === "Right" && "submenu" in item) return child.open(highlight(), true);
    if (event.key === "Return" || event.key === "KP_Enter") activate(item, highlight(), true);
  }
  return (
    <MenuPopup
      width={266}
      side={parent ? "right" : "bottom"}
      align={toolbar ? "end" : "start"}
      gap={parent ? 9 : toolbar ? 6 : 0}
      shift={parent ? -7 : 0}
      onClose={parent?.close ?? close}
      onKey={key}
    >
      {() =>
        items().map((item, i) => (
          <>
            {i > 0 && item.divider && <view class="h-px mx-2 my-1 bg-line shrink-0" />}
            <view
              class="h-[34px] shrink-0 items-center px-2.5 gap-2.5 rounded-small hover:bg-hover"
              style={() => ({ background: highlight() === i ? colors.selected : undefined })}
              accessibility={{ role: "menuitem", label: item.label }}
              onHover={(over) => {
                if ("submenu" in item) child.hover(i, over);
                else if (over) child.close();
                if (over) pick(i);
              }}
              onClick={() => activate(item, i)}
            >
              {item.icon ? <Icon name={item.icon} size={15} /> : <view class="w-[15px]" />}
              <view class="grow min-w-0 text-body truncate">{item.label}</view>
              {"submenu" in item && <MenuChevron side="right" open={() => child.active() === i} />}
              {"submenu" in item &&
                (() =>
                  child.active() === i &&
                  (typeof item.submenu === "string" ? (
                    <OpenInMenu uri={item.submenu} browser={app} submenu={child} />
                  ) : (
                    <Menu app={app} choices={item.submenu} parent={child} />
                  )))}
              {item.hint && <view class="text-muted text-caption">{item.hint}</view>}
            </view>
          </>
        ))
      }
      {() =>
        tabs &&
        showZoom() && (
          <view
            class="h-[38px] items-center pl-2.5 pr-1 gap-2.5"
            onHover={(over) => {
              if (over) child.close();
            }}
          >
            <Icon name="view-grid" size={15} />
            <view class="grow min-w-0 text-body truncate">{t("rover-more-icon-size")}</view>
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
    </MenuPopup>
  );
}

export function ActionsMenu({ app, tabs }: { app: Browser; tabs?: Tabs }) {
  return (
    <view class="items-center justify-center">
      <ToolbarButton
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

function Name({ app, edit }: { app: Browser; edit: Extract<DialogState, { type: "file" | "folder" }> }) {
  const [value, setValue] = createSignal(t("rover-default-" + edit.type + "-name"));
  const title = t("rover-new-" + edit.type);
  const invalid = () => !value().trim() || [".", ".."].includes(value()) || value().includes("/");
  function submit() {
    if (!invalid()) app.execute({ action: edit.type, name: value() });
  }
  return (
    <Dialog
      title={title}
      onClose={app.close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={app.close} />
          <Button label={t("rover-create")} primary onClick={submit} disabled={invalid} />
        </>
      }
    >
      <view class="items-center gap-3">
        <view class="size-11 shrink-0 items-center justify-center">
          <Icon
            name={edit.type === "folder" ? "folder" : "text-x-generic"}
            color={edit.type === "folder" ? folderColor : fileColor}
            size={36}
          />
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
  return (
    <DialogLayer
      current={() => {
        const op = conflict();
        if (op) return () => <Conflict app={app} op={op} />;
        const state = app.dialog();
        return state && (() => render(state));
      }}
    />
  );
  function render(state: DialogState) {
    if (state.type === "renameMany") return <RenameMany app={app} entries={state.entries} />;
    if (state.type === "compress") return <Compress app={app} edit={state} />;
    if (state.type === "permissions") return <Permissions app={app} edit={state} />;
    if (state.type === "multiple") return <Multiple app={app} entries={state.entries} />;
    if (state.type === "drive") return <Drive app={app} drive={state.drive} />;
    if (state.type === "inspect")
      return state.preview ? <QuickLook app={app} entry={state.entry} /> : <Properties app={app} entry={state.entry} />;
    if (state.type === "error")
      return (
        <Dialog
          title={t("rover-operation-failed")}
          onClose={app.close}
          actions={<Button label={t("ui-dialog-close")} onClick={app.close} />}
        >
          <view class="text-body">{state.message.startsWith("rover-") ? t(state.message) : state.message}</view>
        </Dialog>
      );
    if (state.type === "empty")
      return (
        <Dialog
          title={
            state.all ? t("rover-empty-trash-title") : t("rover-delete-forever-title", { count: state.uris.length })
          }
          onClose={app.close}
          actions={
            <>
              <Button label={t("ui-dialog-cancel")} onClick={app.close} />
              <Button
                label={t(state.all ? "rover-empty-trash" : "rover-delete-forever-confirm")}
                primary
                destructive
                onClick={() => app.execute({ action: "empty", uris: state.uris })}
              />
            </>
          }
        >
          <view class="text-body">
            {t(state.all ? "rover-empty-trash-description" : "rover-delete-forever-description")}
          </view>
        </Dialog>
      );
    return <Name app={app} edit={state} />;
  }
}
