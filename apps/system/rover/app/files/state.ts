import {
  after,
  batch,
  copyFiles,
  pasteFiles,
  canPasteFiles,
  copyText,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onModifiers,
  type Accessor,
} from "@lantharos/adler";
import { createSelection, focusSearch } from "@lantharos/kontur";
import { history, offerApps, openFile, paths, settle, type Command, type Entry, type Place } from "../commands.ts";
import { isCloudDocument } from "../connections/cloud.tsx";
import { isPlace, parentOf } from "../folder/entries.ts";
import { completed, createJobs, type Completed } from "./jobs.ts";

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
  /** Deletes files where there is no trash. */
  | { type: "delete"; uris: string[] };

export function selection(
  files: Accessor<Entry[]>,
  location: Accessor<string | undefined>,
  /** Whether what’s deleted here is gone for good. */
  erases: Accessor<boolean>,
) {
  const chosen = createSelection(files, (entry: Entry) => entry.uri);
  const { select, choose, toggle, selectAll } = chosen;
  const [cutItems, markCut] = createSignal(new Set<string>());
  createEffect(() => {
    if (!canPasteFiles()) markCut(new Set());
  });
  const [editing, edit] = createSignal<string | null>(null);
  const [dialog, setDialog] = createSignal<DialogState | null>(null);
  const { jobs, start } = createJobs();
  const inTrash = () => location()?.startsWith("trash:") ?? false;
  const virtual = () => !isPlace(location());
  const find = (uri: string) => files().find((entry) => entry.uri === uri);
  /** Opens a file with one of its apps. Archives that Rover itself opens are extracted beside them. */
  async function openWith({ uri }: Entry, app?: string) {
    if (await openFile(uri, app)) await execute({ action: "extract", uris: [uri] });
  }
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
    focusSearch(false);
    setDialog(state);
  }
  const canUndo = () => history().undo;
  const canRedo = () => history().redo;
  const undo = () => {
    if (canUndo()) void execute({ action: "undo" });
  };
  const redo = () => {
    if (canRedo()) void execute({ action: "redo" });
  };
  const [notice, tell] = createSignal<Completed | null>(null);
  /** What is going on besides work on files. */
  const [busy, setBusy] = createSignal<string | null>(null);
  const [failures, setFailures] = createSignal<string[]>([]);
  const forgetFailure = () => setFailures(failures().slice(1));
  async function execute(command: Command) {
    close();
    const origin = location();
    const before = chosen.marked();
    const original = command.action === "rename" ? find(command.uri)!.name : "";
    if (notice()?.offer) tell(null);
    const done = await start(command);
    if (!done) return;
    const { made, error, trashless } = done;
    batch(() => {
      const told = completed(command, done, original);
      if (told) tell(told);
      if (trashless && "uris" in command) ask({ type: "delete", uris: command.uris });
      else if (error) setFailures([...failures(), error]);
      else if (origin === location() && before === chosen.marked()) {
        const elsewhere = command.action === "transfer" && command.destination && command.destination !== origin;
        if (made.length && !elsewhere) choose(made);
        else select(null);
      }
    });
    if (origin === location()) void settle();
    if (command.action === "extract" && made.length) void offerApps(made);
    return done;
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
    if (entries.length === 1) edit(entries[0]!.uri);
    if (entries.length > 1) ask({ type: "renameMany", entries });
  }
  function copy(cut: boolean) {
    if (inTrash() || (cut && virtual()) || !uris().length) return;
    copyFiles(outermost(), cut);
    markCut(new Set(cut ? uris() : []));
  }
  async function copyPaths() {
    if (!uris().length) return;
    const list = await paths(uris());
    if (list.length) copyText(list.join("\n"));
    markCut(new Set());
  }
  function paste(destination?: string) {
    const here = location();
    if (virtual() || !canPasteFiles()) return;
    pasteFiles((uris, cut) => {
      if (location() === here && !dialog()) void place(uris, cut, destination);
    });
  }
  /** Puts down what was on the clipboard, which then holds cut files where they are now. */
  async function place(uris: string[], cut: boolean, destination: string | null = null) {
    const done = await execute({ action: "transfer", cut, uris, destination });
    if (!cut || !done?.made.length || done.error) return;
    markCut(new Set());
    pasteFiles((offered, cut) => {
      if (cut && offered.length === uris.length && offered.every((uri, i) => uri === uris[i]))
        copyFiles(done.made, false);
    });
  }
  function duplicate() {
    const destination = besides();
    if (!virtual() && destination) void execute({ action: "transfer", uris: uris(), destination, cut: false });
  }
  /** Moves files to the trash, or asks to delete them where there is none. */
  function discard(uris: string[]) {
    if (erases()) ask({ type: "delete", uris });
    else void execute({ action: "trash", uris });
  }
  function remove() {
    if (!uris().length) return;
    if (location() === "trash:///") ask({ type: "empty", uris: uris() });
    else if (!virtual()) discard(outermost());
  }
  function recover() {
    if (location() === "trash:///" && uris().length) void execute({ action: "restore", uris: uris() });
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
        if (!uri || /^(recent|network):/.test(uri)) return;
        highlight?.(true);
        if (open && !stop && (delay === 450 || uri !== location())) stop = after(delay, open);
      },
      drop(uris: string[], _x: number, _y: number, internal: boolean) {
        leave();
        const dest = target();
        if (
          !dest ||
          !uris.length ||
          /^(recent|network):/.test(dest) ||
          uris.some((uri) => dest === uri || dest.startsWith(uri + "/"))
        )
          return;
        if (dest === "trash:///") {
          if (!uris.some((uri) => uri.startsWith("trash:"))) void execute({ action: "trash", uris });
          return;
        }
        const cut = internal ? !modifiers.ctrl : modifiers.shift;
        void execute({ action: "transfer", uris, destination: dest, cut });
      },
    };
  }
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
    notice,
    tell,
    busy,
    setBusy,
    openWith,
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
    jobs,
    failures,
    forgetFailure,
  };
}
