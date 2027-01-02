import { copyText } from "@lantharos/adler";
import type { PlainMessageId } from "@lantharos/kontur";
import { reload, settings, showInFolder } from "../commands.ts";
import { find } from "../editor/search.ts";
import { pickEncoding, pickIndent, pickLanguage, pickLineEnds } from "../editor/pickers.tsx";
import { closeFolder, folder, point, reveal } from "../folder/tree.ts";
import { openPreferences } from "../preferences/index.tsx";
import { change, hasRoomForFiles, toggleReading, zoom } from "../settings.ts";
import { create, openFiles, openFolder } from "../workspace/opening.ts";
import { close, save, saveAll } from "../workspace/saving.tsx";
import { current, isChanged, newTab, opened, step, tabs } from "../workspace/tabs.ts";
import { showPalette } from "./palette.tsx";

export interface Command {
  title: PlainMessageId;
  /** The first of them is shown beside it. */
  keys?: string[];
  /** Keys that the editor listens to by itself. */
  editorKeys?: string;
  available?: () => boolean;
  run: () => void;
}

const hasDocument = () => !!opened();
const path = () => opened()?.file().path ?? null;
const hasFile = () => !!path();

/** Everything Draft can do by name or by key. */
export const COMMANDS: Command[] = [
  { title: "draft-command-new-file", keys: ["ctrl+n"], run: create },
  { title: "draft-tab-new", keys: ["ctrl+t"], run: newTab },
  { title: "draft-command-open-file", keys: ["ctrl+o"], run: openFiles },
  { title: "draft-command-open-folder", keys: ["ctrl+shift+o"], run: openFolder },
  { title: "draft-command-close-folder", available: () => !!folder(), run: closeFolder },
  { title: "draft-command-save", keys: ["ctrl+s"], available: hasDocument, run: () => void save(current()!) },
  {
    title: "draft-command-save-as",
    keys: ["ctrl+shift+s"],
    available: hasDocument,
    run: () => void save(current()!, true),
  },
  { title: "draft-command-save-all", keys: ["ctrl+alt+s"], run: () => void saveAll() },
  {
    title: "draft-command-revert",
    available: () => hasFile() && isChanged(current()!),
    run: () => void reload(opened()!.document.id),
  },
  { title: "draft-command-close-tab", keys: ["ctrl+w"], run: () => close([current()!]) },
  {
    title: "draft-command-close-other-tabs",
    available: () => tabs().length > 1,
    run: () => close(tabs().filter((tab) => tab !== current())),
  },
  { title: "draft-command-next-tab", keys: ["ctrl+Tab", "ctrl+Next"], run: () => step(1) },
  { title: "draft-command-previous-tab", keys: ["ctrl+shift+Tab", "ctrl+Prior"], run: () => step(-1) },
  { title: "draft-command-go-to-file", keys: ["ctrl+p"], run: () => showPalette() },
  { title: "draft-command-show-commands", keys: ["ctrl+shift+p"], run: () => showPalette(">") },
  { title: "draft-command-go-to-line", keys: ["ctrl+g"], available: hasDocument, run: () => showPalette(":") },
  { title: "draft-command-find", keys: ["ctrl+f"], available: hasDocument, run: () => find() },
  { title: "draft-command-replace", keys: ["ctrl+h"], available: hasDocument, run: () => find(true) },
  {
    title: "draft-command-select-matches",
    editorKeys: "ctrl+shift+l",
    available: hasDocument,
    run: () => opened()!.document.run("selectSame"),
  },
  {
    title: "draft-command-toggle-comment",
    editorKeys: "ctrl+slash",
    available: hasDocument,
    run: () => opened()!.document.run("toggleComment"),
  },
  {
    title: "draft-command-trim-whitespace",
    available: hasDocument,
    run: () => opened()!.document.run("trimLineEnds"),
  },
  {
    title: "draft-command-toggle-sidebar",
    keys: ["ctrl+b"],
    available: () => !!folder() && hasRoomForFiles(),
    run: () => change({ files: !settings().files }),
  },
  { title: "draft-command-toggle-wrap", keys: ["alt+z"], run: () => change({ wrap: !settings().wrap }) },
  {
    title: "draft-command-toggle-preview",
    keys: ["ctrl+shift+v"],
    available: () => !!opened()?.file().markdown,
    run: toggleReading,
  },
  {
    title: "draft-command-larger-text",
    keys: ["ctrl+plus", "ctrl+equal", "ctrl+shift+plus", "ctrl+KP_Add"],
    run: () => zoom(1),
  },
  { title: "draft-command-smaller-text", keys: ["ctrl+minus", "ctrl+KP_Subtract"], run: () => zoom(-1) },
  { title: "draft-command-reset-text-size", keys: ["ctrl+0", "ctrl+KP_0"], run: () => zoom(0) },
  { title: "draft-command-change-language", available: hasDocument, run: () => void pickLanguage() },
  { title: "draft-command-change-encoding", available: hasDocument, run: pickEncoding },
  { title: "draft-command-change-indentation", available: hasDocument, run: pickIndent },
  { title: "draft-command-change-line-endings", available: hasDocument, run: pickLineEnds },
  {
    title: "draft-command-reveal",
    available: () => hasFile() && !!folder(),
    run: () => {
      change({ files: true });
      point(null);
      void reveal(path()!);
    },
  },
  { title: "draft-command-show-in-rover", available: hasFile, run: () => void showInFolder(path()!) },
  { title: "draft-command-copy-path", available: hasFile, run: () => copyText(path()!) },
  { title: "draft-preferences", keys: ["ctrl+comma"], run: openPreferences },
];

export const isAvailable = ({ available }: Command) => available?.() ?? true;
