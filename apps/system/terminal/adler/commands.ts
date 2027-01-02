// Written by Adler from the app's Rust code.

import { command, event, topicFromSetup, type MessageValue } from "@lantharos/adler";

export const openTerminal = (id: number, opening: Opening, size: Size) => command<void>("open_terminal", { id, opening, size });

export const closeTerminal = (id: number) => command<void>("close_terminal", { id });

/** The programs that would stop if these terminals closed. */
export const programsIn = (ids: number[]) => command<string[]>("programs_in", { ids });

export const fit = (id: number, size: Size) => command<void>("fit", { id, size });

export const setSight = (id: number, sight: Sight) => command<void>("set_sight", { id, sight });

/** Puts a row on top, or goes to the end without one. */
export const scrollTo = (id: number, row?: number | null) => command<void>("scroll_to", { id, row });

/** Goes to the command before what is in sight, or after it. */
export const scrollToCommand = (id: number, forwards: boolean) => command<void>("scroll_to_command", { id, forwards });

export const findText = (id: number, query: string, matchCase: boolean, regex: boolean) => command<void>("find_text", { id, query, match_case: matchCase, regex });

export const findNext = (id: number, back: boolean) => command<void>("find_next", { id, back });

export const stopFinding = (id: number) => command<void>("stop_finding", { id });

export const selectAll = (id: number) => command<void>("select_all", { id });

export const copySelection = (id: number) => command<void>("copy_selection", { id });

/** Forgets everything above the prompt. */
export const clear = (id: number) => command<void>("clear", { id });

export const press = (id: number, stroke: Stroke) => command<void>("press", { id, stroke });

/** Types what an input method made. */
export const typeText = (id: number, text: string) => command<void>("type_text", { id, text });

/** Shows what an input method is still at, where it will be typed. */
export const compose = (id: number, text: string) => command<void>("compose", { id, text });

export const paste = (id: number, text: string) => command<void>("paste", { id, text });

export const point = (id: number, pointer: Pointer) => command<void>("point", { id, pointer });

/** Turns the wheel by a number of rows, which can be a part of one. */
export const turnWheel = (id: number, rows: number, at: Pointer) => command<void>("turn_wheel", { id, rows, at });

/** Hands over the text on the clipboard to the program that asked for it. */
export const giveClipboard = (id: number, text: string) => command<void>("give_clipboard", { id, text });

export const changeSettings = (settings: Settings) => command<void>("change_settings", { settings });

/** Opens a link in the app that is there for it, or says why it doesn't. */
export const followLink = (address: string) => command<Refusal | null>("follow_link", { address });

export const sendNotice = (notice: Notice) => command<void>("send_notice", { notice });

/** What every terminal says about itself. */
export const statuses = topicFromSetup<{ [key in number]: Entry }>("statuses");

/** What the person set for every terminal. */
export const settings = topicFromSetup<Settings>("settings");

/** What this computer has for terminals. */
export const system = topicFromSetup<System>("system");

/** What the window is drawn in around the text. */
export const shades = topicFromSetup<Shades>("shades");

/** The picture on the desktop. */
export const wallpaper = topicFromSetup<Wallpaper>("wallpaper");

/** What the window was opened with. */
export const firstOpening = topicFromSetup<Opening>("first-opening");

/** Terminal was started again while it runs. */
export const onOpened = event<Opening>("opened");

/** Text for the clipboard. */
export const onCopied = event<string>("copied");

/** A terminal needs the text on the clipboard. */
export const onClipboardAsked = event<number>("clipboard-asked");

/** A command that ran for long came to its end while nobody watched. */
export const onCommandFinished = event<CommandFinished>("command-finished");

/** A program had something to say while nobody watched. */
export const onNotified = event<Notified>("notified");

/** Someone wants to see the terminal that a notification was about. */
export const onNoticeClicked = event<number>("notice-clicked");

declare module "@lantharos/adler" {
  interface AppMessages {
    "kontur-color-hue": {};
    "kontur-color-lightness": {};
    "kontur-details": {};
    "kontur-dialog-cancel": {};
    "kontur-dialog-close": {};
    "kontur-dialog-done": {};
    "kontur-edit-copy": {};
    "kontur-edit-copy-link": {};
    "kontur-edit-cut": {};
    "kontur-edit-paste": {};
    "kontur-edit-redo": {};
    "kontur-edit-select-all": {};
    "kontur-edit-undo": {};
    "kontur-key-ctrl": {};
    "kontur-password-hide": {};
    "kontur-password-show": {};
    "kontur-password-strength-fair": {};
    "kontur-password-strength-minimum": { "count": MessageValue };
    "kontur-password-strength-strong": {};
    "kontur-password-strength-weak": {};
    "kontur-picker-empty": {};
    "kontur-picker-search": {};
    "kontur-recovery-key-copied": {};
    "kontur-recovery-key-copy": {};
    "kontur-recovery-key-print": {};
    "kontur-recovery-key-printing": {};
    "kontur-recovery-key-save": {};
    "kontur-recovery-key-saved": {};
    "kontur-retry": {};
    "kontur-search-clear": {};
    "kontur-select-placeholder": {};
    "kontur-stepper-less": {};
    "kontur-stepper-more": {};
    "kontur-strip-next": {};
    "kontur-strip-previous": {};
    "kontur-time-just-now": {};
    "kontur-toast-dismiss": {};
    "kontur-window-back": {};
    "kontur-window-close": {};
    "kontur-window-forward": {};
    "kontur-window-maximize": {};
    "kontur-window-minimize": {};
    "kontur-window-restore": {};
    "kontur-window-sidebar": {};
    "terminal-clipboard-reads": {};
    "terminal-close-cancel": {};
    "terminal-close-confirm": {};
    "terminal-close-description": { "count": MessageValue; "programs": MessageValue };
    "terminal-close-title": {};
    "terminal-copy-on-select": {};
    "terminal-cursor": {};
    "terminal-cursor-bar": {};
    "terminal-cursor-blink": {};
    "terminal-cursor-block": {};
    "terminal-cursor-underline": {};
    "terminal-desktop-app-name": {};
    "terminal-desktop-link-elsewhere": {};
    "terminal-desktop-link-failed": {};
    "terminal-desktop-link-unsupported": {};
    "terminal-desktop-shell-failed": { "error": MessageValue };
    "terminal-failed": { "duration": MessageValue };
    "terminal-finished": { "duration": MessageValue };
    "terminal-history": {};
    "terminal-history-lines": { "count": MessageValue };
    "terminal-menu-clear": {};
    "terminal-menu-close": {};
    "terminal-menu-copy": {};
    "terminal-menu-find": {};
    "terminal-menu-paste": {};
    "terminal-menu-select-all": {};
    "terminal-menu-split-down": {};
    "terminal-menu-split-right": {};
    "terminal-notice-show": {};
    "terminal-paste-administrator": {};
    "terminal-paste-cancel": {};
    "terminal-paste-confirm": {};
    "terminal-paste-control": {};
    "terminal-paste-destructive": {};
    "terminal-paste-lines": { "count": MessageValue };
    "terminal-paste-script": {};
    "terminal-paste-title": {};
    "terminal-preferences": {};
    "terminal-search-close": {};
    "terminal-search-find": {};
    "terminal-search-match-case": {};
    "terminal-search-next": {};
    "terminal-search-none": {};
    "terminal-search-position": { "index": MessageValue; "count": MessageValue };
    "terminal-search-previous": {};
    "terminal-search-regex": {};
    "terminal-see-through": {};
    "terminal-see-through-off": {};
    "terminal-shell": {};
    "terminal-shell-default": { "shell": MessageValue };
    "terminal-style": {};
    "terminal-style-dark": {};
    "terminal-style-desktop": {};
    "terminal-style-light": {};
    "terminal-tab-close": {};
    "terminal-tab-new": {};
    "terminal-tab-untitled": {};
    "terminal-tabs": {};
    "terminal-tabs-side": {};
    "terminal-tabs-top": {};
    "terminal-text-size": {};
    "terminal-text-size-points": { "size": MessageValue };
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
    "ui-encryption-checking": {};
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
    "ui-passphrase-confirm": {};
    "ui-passphrase-field": {};
    "ui-passphrase-length": { "min": MessageValue };
    "ui-passphrase-mismatch": {};
    "ui-passphrase-type-again": {};
    "ui-password-hide": {};
    "ui-password-show": {};
    "ui-power-watts": { "watts": MessageValue };
    "ui-recovery-key-check": { "first": MessageValue; "second": MessageValue; "third": MessageValue };
    "ui-recovery-key-check-title": {};
    "ui-recovery-key-checked": {};
    "ui-recovery-key-copied": {};
    "ui-recovery-key-copy": {};
    "ui-recovery-key-copy-failed": {};
    "ui-recovery-key-label": { "key": MessageValue };
    "ui-recovery-key-print": {};
    "ui-recovery-key-print-failed": {};
    "ui-recovery-key-printing": {};
    "ui-recovery-key-save": {};
    "ui-recovery-key-save-failed": {};
    "ui-recovery-key-saved": {};
    "ui-recovery-key-word": { "number": MessageValue };
    "ui-recovery-key-word-wrong": { "number": MessageValue };
    "ui-recovery-key-write": {};
    "ui-recovery-key-write-description": {};
    "ui-recovery-key-write-title": {};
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

export type Alert = "done" | "failed";

export type Command = {
  text: string,
  /** When it started, in milliseconds. */
  started: number,
  /** How many milliseconds it took, once it's done. */
  took: number | null,
};

export type CommandFinished = {
  id: number,
  text: string,
  /** How long it took, in seconds. */
  took: number,
  failed: boolean,
};

export type CursorStyle = "block" | "bar" | "underline";

/** What the window knows about a terminal. */
export type Entry = {
  alert: Alert | null,
  bells: number,
  ended: boolean,
  /** Why no shell could start in it. */
  error: string | null,
} & Status;

export type Held = {
  shift: boolean,
  ctrl: boolean,
  alt: boolean,
  logo: boolean,
};

/** What a notification says, in the words of the window. */
export type Notice = {
  /** The terminal it is about. */
  id: number,
  app: string,
  title: string,
  body: string,
  /** What to call the button that shows the terminal. */
  show: string,
};

export type Notified = {
  id: number,
  title: string,
  body: string,
};

/** What to start a terminal with, which is a shell in the home folder when it says nothing else. */
export type Opening = {
  directory: string | null,
  command: string[] | null,
};

export type Pointer = {
  action: PointerAction,
  button?: PointerButton | null,
  x: number,
  y: number,
} & Held;

export type PointerAction = "move" | "press" | "release" | "cancel";

export type PointerButton = "left" | "middle" | "right";

/** Why a link wasn't opened. */
export type Refusal =
/** It is of a kind that could do harm. */
"unsupported" |
/** It is for a file on another computer. */
"elsewhere" |
/** No app opens it. */
"failed";

export type SchemePreference = "system" | "dark" | "light";

export type Settings = {
  fontSize: number,
  scrollback: number,
  cursorStyle: CursorStyle,
  cursorBlink: boolean,
  /** How much of the desktop shows behind the text, from 0 to 1. */
  seeThrough: number,
  scheme: SchemePreference,
  tabs: TabPlace,
  shell: string | null,
  copyOnSelect: boolean,
  clipboardReads: boolean,
};

/** The colours around the text, for the window to draw in. */
export type Shades = {
  dark: boolean,
  background: string,
  foreground: string,
  cursor: string,
  ansi: [string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string],
};

/** How much the person has of a terminal. */
export type Sight = {
  visible: boolean,
  /** Whether it's the one that is typed in. */
  focused: boolean,
  /** Whether it is in front of them. */
  seen: boolean,
};

export type Size = {
  columns: number,
  rows: number,
  /** The size of a cell in pixels of the screen. */
  cell: [number, number],
  scale: number,
};

/** What a terminal says about itself. */
export type Status = {
  title: string,
  directory: string | null,
  running: boolean,
  /** How much is done out of one, or less than nothing for a program that doesn't say. */
  progress: number | null,
  takesMouse: boolean,
  bracketed: boolean,
  blinks: boolean,
  /** What is selected, or nothing at all when that is too much to look for. */
  selected: string | null,
  link: string | null,
  /** Which match is the current one, and out of how many. */
  found: [number, number] | null,
  /** The row on top, how many are in sight, and how many there are. */
  scroll: [number, number, number],
  failed: number[],
  pinned: Command | null,
};

export type Stroke = {
  code: number,
  text?: string | null,
  base?: string | null,
  pressed: boolean,
  repeat: boolean,
} & Held;

export type System = {
  home: string,
  shells: string[],
  defaultShell: string,
};

export type TabPlace = "top" | "side";

/** The picture on the desktop, for each style, to show how much of it terminals let through. */
export type Wallpaper = {
  light: string | null,
  dark: string | null,
};
