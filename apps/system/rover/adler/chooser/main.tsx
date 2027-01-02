import { createEffect, createMemo, createSignal, onKey, quit, shortcutKey, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import {
  ConfirmDialog,
  createSelection,
  MenuButton,
  openDialog,
  PromptDialog,
  showMessage,
  ToolbarButton,
  Shell,
  sidebarOpen,
  PageTransition,
  SidePanel,
  dialogOpen,
  focusSearch,
  textFocused,
  t,
  type MenuItem,
} from "@lantharos/kontur";
import { completeName, filterMatcher } from "./filter.ts";
import { createListings } from "../folder/listings.ts";
import { fileOrder, type Place, type Entry } from "../model.ts";
import { DetailsPane } from "../details/pane.tsx";
import { QuickLook } from "../details/quicklook.tsx";
import { sortMenu } from "../menus/sort.ts";
import { PickerSidebar } from "./sidebar.tsx";
import { ChooserBar } from "./bar.tsx";
import { locationBar } from "./location.tsx";
import { Listing, layout } from "./listing.tsx";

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
  address: string;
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
  const listings = createListings();
  const finished = feed<boolean>("chooser.finished");
  const collision = feed<string[]>("chooser.replace");
  const error = feed<string>("chooser.error");
  const [query, search] = createSignal("");
  const [name, rename] = createSignal(config.currentName ?? "");
  const [hidden, showHidden] = createSignal(false);
  const [filter, setFilter] = createSignal(config.filter ?? (config.filters.length ? 0 : null));
  const location = createMemo(() => folder()?.uri);
  const listing = createMemo(() => listings.of(location()));
  const entries = () => listing()?.entries;
  const [details, showDetails] = createSignal(false);
  const [compact, setCompact] = createSignal(false);
  const toggleDetails = () => showDetails((value) => !value);
  const order = fileOrder(() => location() === "recent:///");
  const { groupBy, setGroup, folderSort } = order;
  const { view, controls, arranged } = layout({
    location,
    folder,
    loaded: () => !!listing(),
    entries: () => entries() ?? [],
    places: () => places,
    details,
    showDetails,
    hidden,
    showHidden,
    groupBy,
    setGroup,
    folderSort,
  });
  const [preview, inspect] = createSignal<number | null>(null);
  const save = config.mode === "save";
  const directory = config.directory || config.mode === "save_files";
  const matchers = config.filters.map(filterMatcher);
  function shows({ name, hidden: tucked, directory, mimeType }: Entry) {
    const index = filter();
    if (tucked && !hidden()) return false;
    return index === null || matchers[index]!({ name, isDir: directory, mimeType: mimeType ?? null });
  }
  const filtered = createMemo(() => {
    const needle = query().trim().toLowerCase();
    return (entries() ?? []).filter((entry) => shows(entry) && (!needle || entry.name.toLowerCase().includes(needle)));
  });
  const ordered = createMemo(() => order.order(filtered()));
  const grouped = createMemo(() => order.grouped(ordered(), view() !== "columns"));
  const rows = createMemo(() => grouped().entries);
  const allows = (entry: Entry) => !directory || entry.directory;
  const selection = createSelection<Entry, string>(rows, ({ uri }) => uri, {
    multiple: config.multiple && !save,
    allows: (entry, several) => allows(entry) && (!several || entry.directory === directory),
  });
  const chosen = selection.items;
  const enter = () => chosen().length === 1 && chosen()[0]!.directory && !directory;
  const disabled = () =>
    !folder() ||
    (!enter() && (save ? !name().trim() : !directory && !chosen().length)) ||
    (location() === "recent:///"
      ? !chosen().length
      : config.mode !== "open" && !folder()?.writable && !chosen().some((e) => e.directory));
  const command = (action: string, payload: object = {}) => post("chooser", { action, ...payload });
  function visit(uri: string) {
    focusSearch(false);
    command("visit", { uri });
  }
  let wanted: string | undefined;
  function reveal(folder: string, uri: string) {
    wanted = uri;
    visit(folder);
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
  const create = () => {
    openDialog((close) => (
      <PromptDialog
        title={t("rover-new-folder")}
        value={t("rover-default-folder-name")}
        confirm={t("rover-create")}
        valid={(name) => !!name && !name.includes("/")}
        onConfirm={(name) => command("create", { name })}
        onClose={close}
      />
    ));
  };
  const action =
    config.acceptLabel.replace(/_(?=.)/g, "") ||
    t(save ? "rover-chooser-save" : directory ? "rover-chooser-select" : "rover-open");
  const title =
    config.title ||
    t(save ? "rover-chooser-save-as" : directory ? "rover-chooser-pick-folder" : "rover-chooser-pick-file");
  createEffect(() => {
    if (finished()) quit();
  });
  createEffect(() => {
    const names = collision();
    if (names)
      openDialog((close) => (
        <ConfirmDialog
          title={t("rover-chooser-replace-title", { count: names.length, name: names[0]! })}
          detail={t("rover-chooser-replace-description", { count: names.length, names: names.join(", ") })}
          confirm={t("rover-chooser-replace")}
          onConfirm={() => {
            close();
            command("replace");
          }}
          onClose={close}
        />
      ));
  });
  createEffect(() => {
    const message = error();
    if (!message) return;
    inspect(null);
    showMessage(title, message);
  });
  createEffect(() => {
    const trail = folder()?.trail;
    if (!trail) return;
    untrack(() => {
      search("");
      listings.keep(trail.map(({ uri }) => uri));
    });
  });
  createEffect(() => {
    location();
    query();
    filter();
    hidden();
    const loaded = !!listing();
    untrack(() => {
      selection.select(wanted ?? null);
      if (loaded) wanted = undefined;
    });
  });
  createEffect(() => {
    const [entry] = chosen();
    if (save && entry && !entry.directory) rename(entry.name);
  });
  function open(entry: Entry) {
    if (entry.directory && chosen().length <= 1) visit(entry.uri);
    else accept();
  }
  function previewAt(index: number) {
    const entry = rows()[index];
    if (!entry) return;
    if (!save && chosen().length <= 1) selection.select(entry.uri);
    inspect(index);
  }
  const refresh = () => post("folder.refresh", null);
  const quickLook = () => previewAt(Math.max(0, selection.index()));
  onKey((key) => {
    if (dialogOpen() || sidebarOpen()) return;
    const primary = key.ctrl || key.logo;
    if (primary && key.shift && shortcutKey(key) === "n" && folder()?.writable) return create();
    if (key.key === "F5") return refresh();
    if (textFocused()) return;
    if (key.key === "Escape") return quit();
    if ((key.key === "Return" || key.key === "KP_Enter") && !key.repeat && selection.index() === -1) return accept();
    if ((key.alt && key.key === "Up") || key.key === "BackSpace") return up();
    if (key.alt && shortcutKey(key) === "p") return toggleDetails();
    if (key.alt && key.key === "Down") {
      const [entry] = chosen();
      if (entry?.directory) visit(entry.uri);
    }
    if (primary && shortcutKey(key) === "h") showHidden(!hidden());
  });
  const more = (): MenuItem[][] => [
    [
      {
        label: t("rover-more-show-hidden"),
        icon: "view-reveal",
        checked: hidden(),
        onClick: () => showHidden(!hidden()),
        trailing: t("rover-key-ctrl") + "+H",
      },
      { label: t("rover-menu-quick-look"), icon: "eye", disabled: !rows().length, onClick: quickLook },
    ],
    [
      {
        label: t("rover-more-go-to-location"),
        icon: "square-pen",
        onClick: () => bar.start(),
        trailing: t("rover-key-ctrl") + "+L",
      },
      { label: t("rover-more-refresh"), icon: "refresh-cw", onClick: refresh, trailing: "F5" },
    ],
  ];
  const overlay = () => {
    const index = preview();
    const entry = index === null ? undefined : rows()[index];
    const close = () => inspect(null);
    return (
      entry && (
        <QuickLook
          entry={entry}
          app={{ places: () => places, files: rows, selectedIndex: () => preview() ?? -1, close, previewAt }}
        />
      )
    );
  };
  const bar = locationBar({ folder, hidden, visit, up });
  return (
    <Shell
      locationBar={bar.id}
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
          <MenuButton
            toolbar
            icon={() => (order.descending() ? "arrow-down-wide-narrow" : "arrow-up-narrow-wide")}
            label={t("rover-sort")}
            groups={() => sortMenu(order, view() !== "columns")}
          />
          <ToolbarButton
            icon="folder-new"
            label={t("rover-new-folder")}
            disabled={() => !folder()?.writable}
            onClick={create}
          />
          <ToolbarButton
            icon="sidebar-show-right"
            label={t("rover-details")}
            selected={details}
            onClick={toggleDetails}
          />
          <MenuButton toolbar icon="ellipsis" label={t("rover-more")} groups={more} />
        </>
      }
      overlay={overlay}
    >
      <view class="grow min-h-0 overflow-hidden" onLayout={(width) => setCompact(width < 590)}>
        <PageTransition page={location} view={view} depth={bar.depth}>
          <Listing
            folder={folder}
            listings={listings}
            loaded={() => !!listing()}
            arrange={(entries) => order.order(entries.filter(shows))}
            reveal={reveal}
            rows={rows}
            order={order}
            sections={() => grouped().sections}
            location={location}
            places={() => places}
            view={view}
            arranged={arranged}
            hidden={hidden}
            allows={allows}
            selection={selection}
            open={open}
            visit={visit}
            up={up}
            preview={quickLook}
            searching={() => !!query()}
            clear={() => search("")}
            create={create}
          />
        </PageTransition>
        <SidePanel open={details} overlay={compact}>
          {() => (
            <DetailsPane
              app={{
                current: () => folder()?.trail.at(-1),
                folder: () => ({ path: folder()?.trail ?? [] }),
                files: rows,
                places: () => places,
                selectedEntries: chosen,
                inspect: quickLook,
              }}
            />
          )}
        </SidePanel>
      </view>
      <ChooserBar
        config={config}
        folder={folder}
        sizing={() => view() === "grid" && arranged}
        app={{ places: () => places }}
        chosen={chosen}
        name={name}
        rename={(value) => {
          selection.clear();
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
