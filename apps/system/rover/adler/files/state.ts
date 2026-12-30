import {
  after,
  copyFiles,
  pasteFiles,
  canPasteFiles,
  copyText,
  batch,
  createEffect,
  createMemo,
  createSignal,
  feed,
  onCleanup,
  onModifiers,
  post,
  untrack,
  type Accessor,
} from "@lantharos/adler";
import { focusSearch, t } from "@luft/porcelain";
import type { Place, Entry } from "../model.ts";
import { isCloudDocument } from "../connections/cloud.tsx";

export type DialogState =
  | { type: "multiple"; entries: Entry[] }
  | { type: "drive"; drive: Place }
  | { type: "renameMany"; entries: Entry[] }
  | { type: "compress"; entries: Entry[] }
  | { type: "permissions"; entry: Entry; identity: string; mode: number }
  | { type: "inspect"; entry: Entry; preview: boolean }
  | { type: "folder" | "file" }
  | { type: "empty"; uris: string[]; all?: boolean }
  | { type: "error"; message: string };
export type Command =
  | { action: "renameMany"; entries: [string, string][] }
  | { action: "undo" | "redo" }
  | { action: "permissions"; uri: string; identity: string; mode: number }
  | { action: "compress"; uris: string[]; name: string; zip: boolean }
  | { action: "extract"; uris: string[] }
  | { action: "folder" | "file"; name: string }
  | { action: "rename"; original: string; name: string; uri: string }
  | { action: "transfer"; cut: boolean; uris: string[]; destination?: string; clipboard?: boolean }
  | { action: "trash" | "restore" | "empty"; uris: string[]; dropped?: boolean };

export type Completed = { title: string; redo: boolean };

function completedTitle(command: Command) {
  switch (command.action) {
    case "undo":
      return t("rover-history-undone");
    case "redo":
      return t("rover-history-redone");
    case "permissions":
      return t("rover-history-permissions");
    case "file":
    case "folder":
      return t("rover-history-created", { name: command.name });
    case "rename":
      return t("rover-history-renamed", { from: command.original, to: command.name });
    case "renameMany":
      return t("rover-history-renamed-many", { count: command.entries.length });
    case "restore":
      return t("rover-history-restored", { count: command.uris.length });
    default:
      return t("rover-operation-done", {
        operation: command.action === "transfer" ? (command.cut ? "move" : "copy") : command.action,
      });
  }
}

export function selection(
  files: Accessor<Entry[]>,
  location: Accessor<string | undefined>,
  activate: (entry: Entry) => void,
) {
  const [ids, mark] = createSignal(new Set<string>());
  const [cursor, point] = createSignal<string | null>(null);
  const [anchor, setAnchor] = createSignal<string | null>(null);
  const [cutItems, markCut] = createSignal(new Set<string>());
  createEffect(() => {
    if (!canPasteFiles()) markCut(new Set());
  });
  const [editing, edit] = createSignal<string | null>(null);
  const [dialog, setDialog] = createSignal<DialogState | null>(null);
  const [busy, run] = createSignal<Command | null>(null);
  const [pending, showProgress] = createSignal(false);
  const [menu, setMenu] = createSignal<string | null>(null);
  const inTrash = () => location()?.startsWith("trash:") ?? false;
  const virtual = () => inTrash() || !!location()?.match(/^(recent|network):/);
  const positions = createMemo(() => {
    const entries = files();
    let index: Map<string, number> | undefined;
    return (uri: string | null) => {
      if (!uri) return -1;
      if (!index) {
        index = new Map();
        entries.forEach((entry, i) => index!.set(entry.uri, i));
      }
      return index.get(uri) ?? -1;
    };
  });
  const find = (uri: string) => files()[positions()(uri)];
  const extract = feed<[string]>("rover.extract");
  createEffect(() => {
    const uri = extract()?.[0];
    if (!uri) return;
    untrack(() => {
      const entry = find(uri);
      if (entry?.archive && !entry.locked) execute({ action: "extract", uris: [uri] });
    });
  });
  const selectedEntries = createMemo(() => {
    const entries = files();
    const lookup = positions();
    const result: Entry[] = [];
    for (const uri of ids()) {
      const entry = entries[lookup(uri)];
      if (entry) result.push(entry);
    }
    return result;
  });
  const selectedIndex = createMemo(() => positions()(cursor()));
  const selected = createMemo(() => files()[selectedIndex()]);
  const contains = (entry: Entry) => ids().has(entry.uri);
  const uris = createMemo(() => selectedEntries().map((e) => e.uri));
  const dragging = (entry: Entry) => {
    if (!contains(entry)) select(entry.uri);
    return selectedEntries().some(isCloudDocument) ? [] : uris();
  };
  function choose(keys: string[], uri = keys.at(-1) ?? null) {
    batch(() => {
      mark(new Set(keys));
      point(uri);
      setAnchor(uri);
    });
  }
  const select = (uri: string | null) => choose(uri ? [uri] : []);
  function extend(uri: string) {
    const start = positions()(anchor());
    if (start < 0) return select(uri);
    const end = positions()(uri);
    const range = files().slice(Math.min(start, end), Math.max(start, end) + 1);
    batch(() => {
      mark(new Set(range.map((entry) => entry.uri)));
      point(uri);
    });
  }
  let modifiers = { ctrl: false, shift: false };
  onModifiers((value) => (modifiers = value));
  let last: { uri: string; when: number } | null = null;
  function toggle(entry: Entry, keepFocus = false) {
    last = null;
    const { uri } = entry;
    choose(contains(entry) ? uris().filter((id) => id !== uri) : [...uris(), uri], keepFocus ? uri : undefined);
  }
  function click(entry: Entry) {
    focusSearch(false);
    const { uri } = entry;
    if (modifiers.ctrl) {
      toggle(entry);
    } else if (modifiers.shift) {
      last = null;
      extend(uri);
    } else if (last?.uri === uri && Date.now() - last.when <= 400 && cursor() === uri) {
      last = null;
      activate(entry);
    } else {
      select(uri);
      last = { uri, when: Date.now() };
    }
  }
  const close = () => setDialog(null);
  function ask(state: DialogState) {
    if (untrack(busy) && !["inspect", "multiple", "drive", "error"].includes(state.type)) return;
    focusSearch(false);
    setDialog(state);
  }
  const history = feed<[boolean, boolean]>("operation.history");
  const canUndo = () => history()?.[0] ?? false;
  const canRedo = () => history()?.[1] ?? false;
  const undo = () => {
    if (canUndo()) execute({ action: "undo" });
  };
  const redo = () => {
    if (canRedo()) execute({ action: "redo" });
  };
  const paths = feed<string[]>("rover.paths");
  createEffect(() => {
    const list = paths();
    if (list?.length) copyText(list.join("\n"));
  });
  let origin: string | undefined;
  let initialSelection: Set<string> | undefined;
  const [completed, complete] = createSignal<Completed | null>(null);
  const done = feed<[string[], string | null, boolean]>("operation.done");
  createEffect(() => {
    const result = done();
    if (!result) return;
    const [uris, error, reversible] = result;
    const command = untrack(busy);
    batch(() => {
      run(null);
      if (reversible && command) complete({ title: completedTitle(command), redo: command.action === "undo" });
      if (error) ask({ type: "error", message: error });
      else if (origin === untrack(location) && initialSelection === untrack(ids)) {
        if (uris.length && !(command?.action === "transfer" && command.destination && command.destination !== origin))
          choose(uris);
        else select(null);
      }
      initialSelection = undefined;
      if (command?.action === "transfer" && command.cut && command.clipboard && !error && uris.length) {
        markCut(new Set());
        pasteFiles((offered, cut) => {
          if (cut && offered.length === command.uris.length && offered.every((uri, i) => uri === command.uris[i]))
            copyFiles(uris, false);
        });
      }
    });
    if (origin === untrack(location)) post("refresh", null);
  });
  createEffect(() => {
    if (!busy()) return showProgress(false);
    onCleanup(after(250, () => showProgress(true)));
  });
  function execute(command: Command) {
    if (busy()) return;
    close();
    origin = location();
    initialSelection = ids();
    complete(null);
    run(command);
    post("operation", command);
  }
  function create(type: "file" | "folder") {
    if (!virtual()) ask({ type });
  }
  function inspect(preview: boolean, entries = selectedEntries()) {
    if (!preview && entries.length > 1) return ask({ type: "multiple", entries });
    const entry = preview ? (selected() ?? entries[0] ?? files()[0]) : entries[0];
    if (preview && entry && !contains(entry)) select(entry.uri);
    if (entry) ask({ type: "inspect", entry, preview });
  }
  function rename() {
    if (virtual()) return;
    const entries = selectedEntries();
    if (entries.length === 1 && !busy()) edit(entries[0]!.uri);
    if (entries.length > 1 && location()?.startsWith("file:")) ask({ type: "renameMany", entries });
  }
  function copy(cut: boolean) {
    if (inTrash() || (cut && virtual()) || !uris().length) return;
    copyFiles(uris(), cut);
    markCut(new Set(cut ? uris() : []));
  }
  function copyPaths() {
    if (!uris().length) return;
    post("rover.paths", uris());
    markCut(new Set());
  }
  function paste(destination?: string) {
    const here = location();
    if (virtual() || !canPasteFiles()) return;
    pasteFiles((uris, cut) => {
      if (location() === here && !dialog()) execute({ action: "transfer", cut, uris, destination, clipboard: true });
    });
  }
  function duplicate() {
    if (!virtual() && uris().length) execute({ action: "transfer", uris: uris(), cut: false });
  }
  function remove() {
    if (!uris().length) return;
    if (location() === "trash:///") ask({ type: "empty", uris: uris() });
    else if (!virtual()) execute({ action: "trash", uris: uris() });
  }
  function recover() {
    if (location() === "trash:///" && uris().length) execute({ action: "restore", uris: uris() });
  }
  function dropTarget(
    destination?: string | Accessor<string | undefined>,
    open?: () => void,
    highlight?: (over: boolean) => void,
    delay = 700,
  ) {
    const target = () => (typeof destination === "function" ? destination() : (destination ?? location()));
    let stop: (() => void) | undefined;
    function leave() {
      stop?.();
      stop = undefined;
      highlight?.(false);
    }
    onCleanup(() => stop?.());
    return {
      hover(over: boolean) {
        if (!over) return leave();
        const uri = target();
        if (!uri || busy() || /^(recent|network):/.test(uri)) return;
        highlight?.(true);
        if (open && !stop && (delay === 450 || uri !== location())) stop = after(delay, open);
      },
      drop(uris: string[], _x: number, _y: number, internal: boolean) {
        leave();
        const dest = target();
        if (
          !dest ||
          busy() ||
          !uris.length ||
          /^(recent|network):/.test(dest) ||
          uris.some((uri) => dest === uri || dest.startsWith(uri + "/"))
        )
          return;
        if (dest === "trash:///") {
          if (!uris.some((uri) => uri.startsWith("trash:"))) execute({ action: "trash", uris, dropped: true });
          return;
        }
        const cut = internal ? !modifiers.ctrl : modifiers.shift;
        execute({ action: "transfer", uris, destination: dest, cut });
      },
    };
  }
  const cancel = () => post("operation.cancel", null);
  const selectAll = () => choose(files().map((entry) => entry.uri));
  return {
    editing,
    edit,
    find,
    choose,
    select,
    extend,
    selectAll,
    contains,
    click,
    toggle,
    dragging,
    selectedIndex,
    selectedEntries,
    selected,
    inTrash,
    virtual,
    completed,
    canUndo,
    canRedo,
    undo,
    redo,
    copyPaths,
    cutItems,
    canPasteFiles,
    menu,
    setMenu,
    dialog,
    ask,
    close,
    inspect,
    create,
    rename,
    copy,
    paste,
    duplicate,
    remove,
    recover,
    dropTarget,
    execute,
    busy,
    pending,
    cancel,
  };
}
