import {
  after,
  copyFiles,
  pasteFiles,
  canPasteFiles,
  copyText,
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
import { createSelection, focusSearch } from "@luft/kontur";
import { completedTitle, createJobs, subject, type Command, type Completed } from "./jobs.ts";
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
  /** Deletes files where there is no trash. */
  | { type: "delete"; uris: string[] };
/** Something to say about work that isn’t a file operation. */
export interface Said {
  title: string;
  busy?: boolean;
}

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
  const [completed, complete] = createSignal<Completed | null>(null);
  const [said, say] = createSignal<Said | null>(null);
  const [failures, setFailures] = createSignal<string[]>([]);
  const fail = (message: string) => setFailures([...failures(), message]);
  const forgetFailure = () => setFailures(failures().slice(1));
  function execute(command: Command) {
    close();
    const origin = location();
    const before = chosen.marked();
    const pasted = command.action === "transfer" && command.clipboard && command.cut ? command.uris : undefined;
    complete(null);
    start(command, (made, error, reversible, job) => {
      if (reversible)
        complete({ job, title: completedTitle(command), detail: subject(command), redo: command.action === "undo" });
      if (error === "trashless" && "uris" in command) ask({ type: "delete", uris: command.uris });
      else if (error) fail(error);
      else if (origin === location() && before === chosen.marked()) {
        const elsewhere = command.action === "transfer" && command.destination && command.destination !== origin;
        if (made.length && !elsewhere) choose(made);
        else select(null);
      }
      if (pasted && !error && made.length) {
        markCut(new Set());
        pasteFiles((offered, cut) => {
          if (cut && offered.length === pasted.length && offered.every((uri, i) => uri === pasted[i]))
            copyFiles(made, false);
        });
      }
      if (origin === location()) post("folder.settled", null);
    });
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
  /** Moves files to the trash, or asks to delete them where there is none. */
  function discard(uris: string[]) {
    if (erases()) ask({ type: "delete", uris });
    else execute({ action: "trash", uris });
  }
  function remove() {
    if (!uris().length) return;
    if (location() === "trash:///") ask({ type: "empty", uris: uris() });
    else if (!virtual()) discard(outermost());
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
          if (!uris.some((uri) => uri.startsWith("trash:"))) execute({ action: "trash", uris });
          return;
        }
        const cut = internal ? !modifiers.ctrl : modifiers.shift;
        execute({ action: "transfer", uris, destination: dest, cut });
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
    jobs,
    failures,
    fail,
    forgetFailure,
  };
}
