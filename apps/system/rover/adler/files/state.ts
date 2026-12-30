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
import { createSelection, focusSearch, t } from "@luft/kontur";
import { parentOf, type Place, type Entry } from "../model.ts";
import { isCloudDocument } from "../connections/cloud.tsx";

export type DialogState =
  | { type: "multiple"; entries: Entry[] }
  | { type: "drive"; drive: Place }
  | { type: "renameMany"; entries: Entry[] }
  | { type: "compress"; entries: Entry[] }
  | {
      type: "permissions";
      entry: Entry;
      mode: number;
      /** What the file was when it was looked at. Missing for one that isn’t yours to change. */
      identity: string | null;
      owner: string | null;
      group: string | null;
    }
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

export type Completed = { title: string; detail?: string; redo: boolean };

/** Something to say about work that isn’t a file operation. */
export interface Said {
  title: string;
  busy?: boolean;
}

/** What a command was about: its only file, or how many there were. */
function subject(command: Command) {
  if (!("uris" in command) || !command.uris.length || command.action === "restore") return;
  const [uri] = command.uris;
  if (command.uris.length > 1) return t("rover-status-items", { count: command.uris.length });
  return decodeURIComponent(uri!.slice(uri!.lastIndexOf("/") + 1));
}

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

export function selection(files: Accessor<Entry[]>, location: Accessor<string | undefined>) {
  const chosen = createSelection(files, (entry: Entry) => entry.uri);
  const { select, choose, toggle, selectAll } = chosen;
  const [cutItems, markCut] = createSignal(new Set<string>());
  createEffect(() => {
    if (!canPasteFiles()) markCut(new Set());
  });
  const [editing, edit] = createSignal<string | null>(null);
  const [dialog, setDialog] = createSignal<DialogState | null>(null);
  const [busy, run] = createSignal<Command | null>(null);
  const [pending, showProgress] = createSignal(false);
  const inTrash = () => location()?.startsWith("trash:") ?? false;
  const virtual = () => inTrash() || !!location()?.match(/^(recent|network):/);
  const find = (uri: string) => files().find((entry) => entry.uri === uri);
  const extract = feed<[string]>("rover.extract");
  createEffect(() => {
    const uri = extract()?.[0];
    if (!uri) return;
    untrack(() => {
      const entry = find(uri);
      if (entry?.archive && !entry.locked) execute({ action: "extract", uris: [uri] });
    });
  });
  const selectedEntries = chosen.items;
  const selected = createMemo(() => files()[chosen.index()]);
  const contains = (entry: Entry) => chosen.has(entry.uri);
  const uris = createMemo(() => selectedEntries().map((e) => e.uri));
  /** What’s selected, without anything that goes along with a selected folder. */
  function outermost() {
    return uris().filter((uri) => {
      for (let at = uri.lastIndexOf("/"); at > 0; at = uri.lastIndexOf("/", at - 1))
        if (chosen.has(uri.slice(0, at))) return false;
      return true;
    });
  }
  /** The folder that holds everything selected. */
  const besides = createMemo(() => {
    const [first, ...others] = new Set(uris().map(parentOf));
    if (others.length) return;
    const here = location();
    return first === here?.replace(/\/$/, "") ? here : first;
  });
  const dragging = (entry: Entry) => {
    if (!contains(entry)) select(entry.uri);
    return selectedEntries().some(isCloudDocument) ? [] : outermost();
  };
  let modifiers = { ctrl: false, shift: false };
  onModifiers((value) => (modifiers = value));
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
  let initialSelection: ReadonlySet<string> | undefined;
  const [completed, complete] = createSignal<Completed | null>(null);
  const [said, say] = createSignal<Said | null>(null);
  const done = feed<[string[], string | null, boolean]>("operation.done");
  createEffect(() => {
    const result = done();
    if (!result) return;
    const [uris, error, reversible] = result;
    const command = untrack(busy);
    batch(() => {
      run(null);
      if (reversible && command) {
        complete({ title: completedTitle(command), detail: subject(command), redo: command.action === "undo" });
      }
      if (error) ask({ type: "error", message: error });
      else if (origin === untrack(location) && initialSelection === untrack(chosen.marked)) {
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
    initialSelection = chosen.marked();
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
    copyFiles(outermost(), cut);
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
    if (!virtual() && besides()) execute({ action: "transfer", uris: uris(), destination: besides(), cut: false });
  }
  function remove() {
    if (!uris().length) return;
    if (location() === "trash:///") ask({ type: "empty", uris: uris() });
    else if (!virtual()) execute({ action: "trash", uris: outermost() });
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
  return {
    editing,
    edit,
    find,
    choose,
    select,
    selectAll,
    contains,
    toggle,
    besides,
    dragging,
    selection: chosen,
    selectedIndex: chosen.index,
    selectedEntries,
    selected,
    inTrash,
    virtual,
    completed,
    said,
    say,
    canUndo,
    canRedo,
    undo,
    redo,
    copyPaths,
    cutItems,
    canPasteFiles,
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
