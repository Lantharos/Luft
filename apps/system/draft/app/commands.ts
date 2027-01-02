// Written by Adler from the app's Rust code.

import { command, event, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** A Markdown document the way it reads, with the pictures it has from `folder` on. */
export const readMarkdown = (document: number, folder?: string | null) => command<Block[]>("read_markdown", { document, folder });

export const languageChoices = () => command<Choice[]>("language_choices");

/** Shows a file where it is, in the app for files. */
export const showInFolder = (path: string) => command<void>("show_in_folder", { path });

export const changeSettings = (settings: Settings) => command<void>("change_settings", { settings });

export const forget = (path: string) => command<void>("forget", { path });

/** The start of the first `most` recent files that are still there. */
export const papers = (most: number) => command<Paper[]>("papers", { most });

/** The files and folders right in a folder, folders first. */
export const list = (folder: string) => command<Entry[]>("list", { folder });

/** Looks up what files there are, for `find_files`. */
export const indexFiles = (folder: string) => command<void>("index_files", { folder });

export const findFiles = (letters: string) => command<Match[]>("find_files", { letters });

export const newDocument = () => command<number>("new_document");

/** Closes documents with whatever wasn’t saved. */
export const closeDocuments = (closed: number[]) => command<void>("close_documents", { closed });

export const setLanguage = (document: number, language?: string | null) => command<void>("set_language", { document, language });

export const setIndent = (document: number, spaces: boolean, width: number) => command<void>("set_indent", { document, spaces, width });

/** Goes by what the text is indented with already. */
export const findIndent = (document: number) => command<void>("find_indent", { document });

/** Changes how lines end when the document is saved. */
export const setReturns = (document: number, returns: boolean) => command<void>("set_returns", { document, returns });

/** Changes what the document is saved in. */
export const setEncoding = (document: number, encoding: string) => command<void>("set_encoding", { document, encoding });

export const openPaths = (paths: string[]) => command<Opened>("open_paths", { paths });

/** Lets the person choose files to open. */
export const chooseFiles = (folder?: string | null) => command<Opened>("choose_files", { folder });

/** Starts over from the file, in another encoding if one is given. */
export const reload = (document: number, encoding?: string | null) => command<void>("reload", { document, encoding });

/**
 * Saves a document, and asks where when it has no file yet or `elsewhere` is wanted. Gives whether
 * it was saved.
 */
export const saveDocument = (document: number, elsewhere: boolean, name: string, folder?: string | null) => command<boolean>("save_document", { document, elsewhere, name, folder });

/** Keeps what is written in the document, whatever happened to its file. */
export const keepMine = (document: number) => command<void>("keep_mine", { document });

/**
 * Makes sure that everything is there when Draft opens again. Gives the documents whose changes
 * would be lost.
 */
export const finish = () => command<number[]>("finish");

/**
 * Opens what was open the last time, and what Draft was opened with now. An interface that starts
 * over gets what is open already.
 */
export const begin = () => command<Beginning>("begin");

/** Keeps what the window shows, for the next time. */
export const remember = (layout: Layout) => command<void>("remember", { layout });

export const files = topicFromSetup<File[]>("files");

export const session = topicFromSetup<Sessions>("session");

export const recent = topicFromSetup<Recent>("recent");

export const settings = topicFromSetup<Settings>("settings");

/** Files and folders that Draft was opened with while it was open already. */
export const onLaunched = event<string[]>("launched");

/** Folders that have other files in them than before. */
export const onFoldersChanged = event<string[]>("folders_changed");

declare module "@lantharos/adler" {
  interface AppMessages {
    "draft-close-cancel": {};
    "draft-close-description": {};
    "draft-close-discard": {};
    "draft-close-save": {};
    "draft-close-title": { "name": MessageValue };
    "draft-close-title-files": { "count": MessageValue };
    "draft-command-change-encoding": {};
    "draft-command-change-indentation": {};
    "draft-command-change-language": {};
    "draft-command-change-line-endings": {};
    "draft-command-close-folder": {};
    "draft-command-close-other-tabs": {};
    "draft-command-close-tab": {};
    "draft-command-copy-path": {};
    "draft-command-find": {};
    "draft-command-go-to-file": {};
    "draft-command-go-to-line": {};
    "draft-command-larger-text": {};
    "draft-command-new-file": {};
    "draft-command-next-tab": {};
    "draft-command-open-file": {};
    "draft-command-open-folder": {};
    "draft-command-previous-tab": {};
    "draft-command-replace": {};
    "draft-command-reset-text-size": {};
    "draft-command-reveal": {};
    "draft-command-revert": {};
    "draft-command-save": {};
    "draft-command-save-all": {};
    "draft-command-save-as": {};
    "draft-command-select-matches": {};
    "draft-command-show-commands": {};
    "draft-command-show-in-rover": {};
    "draft-command-smaller-text": {};
    "draft-command-toggle-comment": {};
    "draft-command-toggle-preview": {};
    "draft-command-toggle-sidebar": {};
    "draft-command-toggle-wrap": {};
    "draft-command-trim-whitespace": {};
    "draft-disk-changed": {};
    "draft-disk-deleted": {};
    "draft-disk-keep": {};
    "draft-disk-reload": {};
    "draft-disk-save-again": {};
    "draft-encoding": {};
    "draft-encoding-arabic": { "code": MessageValue };
    "draft-encoding-baltic": { "code": MessageValue };
    "draft-encoding-central-european": { "code": MessageValue };
    "draft-encoding-chinese-simplified": { "code": MessageValue };
    "draft-encoding-chinese-traditional": { "code": MessageValue };
    "draft-encoding-cyrillic": { "code": MessageValue };
    "draft-encoding-greek": { "code": MessageValue };
    "draft-encoding-hebrew": { "code": MessageValue };
    "draft-encoding-japanese": { "code": MessageValue };
    "draft-encoding-korean": { "code": MessageValue };
    "draft-encoding-reopen": { "encoding": MessageValue };
    "draft-encoding-save": { "encoding": MessageValue };
    "draft-encoding-turkish": { "code": MessageValue };
    "draft-encoding-vietnamese": { "code": MessageValue };
    "draft-encoding-western": { "code": MessageValue };
    "draft-error-not-text": {};
    "draft-error-read": { "path": MessageValue };
    "draft-error-unknown-encoding": { "encoding": MessageValue };
    "draft-error-unmappable": { "encoding": MessageValue };
    "draft-indent": {};
    "draft-indent-spaces": {};
    "draft-indent-tabs": {};
    "draft-indent-width": {};
    "draft-indentation-detect": {};
    "draft-indentation-spaces": { "count": MessageValue };
    "draft-indentation-tabs": { "width": MessageValue };
    "draft-key-alt": {};
    "draft-key-shift": {};
    "draft-key-tab": {};
    "draft-language": {};
    "draft-line-endings-crlf": {};
    "draft-line-endings-lf": {};
    "draft-line-ends": {};
    "draft-line-go": { "line": MessageValue };
    "draft-line-go-column": { "line": MessageValue; "column": MessageValue };
    "draft-line-prompt": { "lines": MessageValue };
    "draft-menu-close": {};
    "draft-menu-close-others": {};
    "draft-menu-open": {};
    "draft-menu-open-as-folder": {};
    "draft-new-indent": {};
    "draft-palette-nothing": {};
    "draft-pick-encoding": {};
    "draft-pick-indentation": {};
    "draft-pick-language": {};
    "draft-pick-line-endings": {};
    "draft-plain-text": {};
    "draft-preferences": {};
    "draft-recent-forget": {};
    "draft-search-at-least": { "count": MessageValue };
    "draft-search-close": {};
    "draft-search-current": { "current": MessageValue; "total": MessageValue };
    "draft-search-find": {};
    "draft-search-invalid": {};
    "draft-search-match-case": {};
    "draft-search-next": {};
    "draft-search-none": {};
    "draft-search-previous": {};
    "draft-search-regex": {};
    "draft-search-replace": {};
    "draft-search-replace-all": {};
    "draft-search-replacement": {};
    "draft-search-whole-word": {};
    "draft-sidebar-collapse": {};
    "draft-sidebar-go-to-file": {};
    "draft-sidebar-hide": {};
    "draft-sidebar-show": {};
    "draft-status-cursors": { "count": MessageValue };
    "draft-status-selected": { "count": MessageValue };
    "draft-tab-close": { "name": MessageValue };
    "draft-tab-new": {};
    "draft-tabs": {};
    "draft-text-size": {};
    "draft-untitled": {};
    "draft-untitled-numbered": { "number": MessageValue };
    "draft-view": {};
    "draft-view-both": {};
    "draft-view-read": {};
    "draft-view-write": {};
    "draft-wrap": {};
    "ui-details": {};
    "ui-dialog-back": {};
    "ui-dialog-cancel": {};
    "ui-dialog-close": {};
    "ui-dialog-continue": {};
    "ui-dialog-done": {};
    "ui-edit-add-to-dictionary": {};
    "ui-edit-copy": {};
    "ui-edit-cut": {};
    "ui-edit-paste": {};
    "ui-edit-redo": {};
    "ui-edit-select-all": {};
    "ui-edit-undo": {};
    "ui-finger-left-index": {};
    "ui-finger-left-index.inline": {};
    "ui-finger-left-little": {};
    "ui-finger-left-little.inline": {};
    "ui-finger-left-middle": {};
    "ui-finger-left-middle.inline": {};
    "ui-finger-left-ring": {};
    "ui-finger-left-ring.inline": {};
    "ui-finger-left-thumb": {};
    "ui-finger-left-thumb.inline": {};
    "ui-finger-right-index": {};
    "ui-finger-right-index.inline": {};
    "ui-finger-right-little": {};
    "ui-finger-right-little.inline": {};
    "ui-finger-right-middle": {};
    "ui-finger-right-middle.inline": {};
    "ui-finger-right-ring": {};
    "ui-finger-right-ring.inline": {};
    "ui-finger-right-thumb": {};
    "ui-finger-right-thumb.inline": {};
    "ui-fingerprint-added": {};
    "ui-fingerprint-disconnected": {};
    "ui-fingerprint-duplicate": {};
    "ui-fingerprint-failed": {};
    "ui-fingerprint-full": {};
    "ui-fingerprint-not-centered": {};
    "ui-fingerprint-place": { "finger": MessageValue };
    "ui-fingerprint-remove-and-retry": {};
    "ui-fingerprint-retry": {};
    "ui-fingerprint-stage-passed": {};
    "ui-fingerprint-stage-passed-swipe": {};
    "ui-fingerprint-swipe": { "finger": MessageValue };
    "ui-fingerprint-swipe-too-short": {};
    "ui-key-ctrl": {};
    "ui-key-shift": {};
    "ui-media-mute": {};
    "ui-media-pause": {};
    "ui-media-play": {};
    "ui-media-position": {};
    "ui-media-unmute": {};
    "ui-media-volume": {};
    "ui-passphrase-length": { "min": MessageValue };
    "ui-password-hide": {};
    "ui-password-show": {};
    "ui-power-watts": { "watts": MessageValue };
    "ui-recovery-key-check": { "first": MessageValue; "second": MessageValue; "third": MessageValue };
    "ui-recovery-key-check-title": {};
    "ui-recovery-key-print-failed": {};
    "ui-recovery-key-word": { "number": MessageValue };
    "ui-recovery-key-word-wrong": { "number": MessageValue };
    "ui-recovery-key-written": {};
    "ui-remote-images-hidden": {};
    "ui-remote-images-show": {};
    "ui-row-managed": {};
    "ui-security-key-add-title": {};
    "ui-security-key-added": {};
    "ui-security-key-choose-pin": {};
    "ui-security-key-enter-pin": {};
    "ui-security-key-pin-confirm": {};
    "ui-security-key-pin-mismatch": {};
    "ui-security-key-plug-in": {};
    "ui-security-key-ready": {};
    "ui-security-key-touch": {};
    "ui-security-key-touch-again": {};
    "ui-security-key-waiting": {};
    "ui-select-placeholder": {};
    "ui-sign-in-add": {};
    "ui-sign-in-already-added": {};
    "ui-sign-in-blocked": {};
    "ui-sign-in-failed": {};
    "ui-sign-in-key-compromised": {};
    "ui-sign-in-key-not-allowed": {};
    "ui-sign-in-key-unverified": {};
    "ui-sign-in-managed": {};
    "ui-sign-in-no-card": {};
    "ui-sign-in-no-key": {};
    "ui-sign-in-not-authorized": {};
    "ui-sign-in-pin": {};
    "ui-sign-in-pin-too-simple": {};
    "ui-sign-in-timed-out": {};
    "ui-sign-in-wrong-pin": {};
    "ui-split-space": {};
    "ui-split-windows-size": { "size": MessageValue; "used": MessageValue };
    "ui-time-just-now": {};
    "ui-time-yesterday": { "time": MessageValue };
    "ui-toast-details": {};
    "ui-toast-dismiss": {};
    "ui-window-close": {};
    "ui-window-maximize": {};
    "ui-window-minimize": {};
    "ui-window-restore": {};
  }
}

/** What the window starts with. */
export type Beginning = {
  layout: Layout,
  problem: string | null,
  home: string | null,
};

/** A part of a name, and whether it is what was searched for. */
export type Bit = {
  text: string,
  found: boolean,
};

export type Block = ({ heading: {
  level: number,
  parts: Part[],
} }) & { code?: never; item?: never; paragraph?: never; picture?: never; quote?: never; table?: never } | ({ paragraph: {
  parts: Part[],
} }) & { code?: never; heading?: never; item?: never; picture?: never; quote?: never; table?: never } | ({ quote: {
  parts: Part[],
} }) & { code?: never; heading?: never; item?: never; paragraph?: never; picture?: never; table?: never } | ({ item: {
  depth: number,
  mark: Mark,
  parts: Part[],
} }) & { code?: never; heading?: never; paragraph?: never; picture?: never; quote?: never; table?: never } | ({ code: {
  lines: Piece[][],
} }) & { heading?: never; item?: never; paragraph?: never; picture?: never; quote?: never; table?: never } |
/** The first row holds what the columns are called. */
({ table: {
  sides: Side[],
  rows: Part[][][],
} }) & { code?: never; heading?: never; item?: never; paragraph?: never; picture?: never; quote?: never } | ({ picture: {
  path: string,
  label: string,
  width: number | null,
  height: number,
} }) & { code?: never; heading?: never; item?: never; paragraph?: never; quote?: never; table?: never } | "rule";

/** A language to choose, with what people call it. */
export type Choice = {
  id: string,
  title: string,
};

/** How a document compares to its file. */
export type Disk = "current" |
/** Something else wrote to the file while the document had changes of its own. */
"changed" | "gone";

/** What a folder has in it. */
export type Entry = {
  path: string,
  name: string,
  folder: boolean,
};

/** What there is to show about a document besides its text. */
export type File = {
  document: number,
  path: string | null,
  /** Which one without a name it is, counted from one. */
  number: number,
  /** The name of its syntax, and what people call that. */
  language: string | null,
  title: string | null,
  prose: boolean,
  markdown: boolean,
  spaces: boolean,
  width: number,
  encoding: string,
  returns: boolean,
  /** Whether it would be written in another way than its file is. */
  recast: boolean,
  disk: Disk,
};

export type Kept = {
  /** What its copy is called. */
  name: string,
  path: string | null,
  /** Whether it had changes that weren’t saved. */
  changed: boolean,
  /** How its file was when it was read last. */
  stamp: Stamp | null,
  language: string | null,
  encoding: string,
  anchor: number,
  caret: number,
  /** The first line in sight. */
  line: number,
};

/** What the window shows, in the order of its tabs. */
export type Layout = {
  documents: number[],
  current: number | null,
  folder: string | null,
  /** The folders in it whose files are in sight. */
  expanded: string[],
};

/** What stands before an item of a list. */
export type Mark =
/** It goes on with the item above. */
"none" | "dot" | ({ number: number }) & { box?: never } | ({ box: boolean }) & { number?: never };

export type Match = {
  path: string,
  name: Bit[],
  folder: Bit[],
};

/** What came of opening files and folders. */
export type Opened = {
  documents: number[],
  folder: string | null,
  /** Why one of them couldn’t be opened. */
  problem: string | null,
};

/** A file with what it starts with. */
export type Paper = {
  path: string,
  prose: boolean,
  excerpt: Piece[][],
};

export type Part = {
  text: string,
  strong: boolean,
  emphasis: boolean,
  code: boolean,
  href: string | null,
};

/** A part of a line that looks the same throughout. */
export type Piece = {
  text: string,
  look: string | null,
};

/** Files and folders that were open lately, newest first. */
export type Recent = {
  files: string[],
  folders: string[],
};

export type Session = {
  folder: string | null,
  expanded: string[],
  tabs: Kept[],
  /** The name of the copy of the document that was in front. */
  current: string | null,
};

/** What a window with a folder had open, and what one that was opened for files alone did. */
export type Sessions = {
  whole: Session,
  files: Session,
};

/** What the person set for every document. */
export type Settings = {
  textSize: number,
  wrap: boolean,
  /** Whether new documents are indented with spaces instead of tabs, and how wide. */
  spaces: boolean,
  width: number,
  view: View,
  /** Whether the files of the folder are beside the text. */
  files: boolean,
};

/** Which side the cells of a column keep to. */
export type Side = "start" | "center" | "end";

/** What changes about a file when something else writes to it: when it was written, and how long it is. */
export type Stamp = string;

/** How a Markdown document is shown. */
export type View = "write" | "both" | "read";
