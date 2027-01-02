// Written by Adler from the app's Rust code.

import { command, topic, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** Adds the layouts and input methods in these files. */
export const importFiles = (files: string[]) => command<Imported>("import_files", { files });

export const deleteMade = (made: Made) => command<void>("delete_made", { made });

/** Lets the person type with it from now on. */
export const addToSources = (made: Made) => command<void>("add_to_sources", { made });

export const removeFromSources = (made: Made) => command<void>("remove_from_sources", { made });

/** The layouts that come with the system, by name. */
export const systemLayouts = () => command<LayoutEntry[]>("system_layouts");

/** The dead keys that come with the system, the usual ones first. */
export const standardDeadKeys = () => command<StandardDeadKey[]>("standard_dead_keys");

/** Reads a layout that was made here, to change it. */
export const openLayout = (id: string) => command<Layout>("open_layout", { id });

/** Reads any layout, to look at it. */
export const viewLayout = (id: string) => command<Viewed>("view_layout", { id });

/** Makes a layout out of another one, which stays as it is. */
export const createLayout = (name: string, from: string) => command<Made>("create_layout", { name, from });

export const saveLayout = (layout: Layout) => command<void>("save_layout", { layout });

/** Asks for a file with a layout and adds that. Gives null when the person changes their mind. */
export const importLayout = () => command<Made | null>("import_layout");

/** Saves a layout where the person says. Gives false when they change their mind. */
export const exportLayout = (id: string, format: LayoutFormat) => command<boolean>("export_layout", { id, format });

/** A name for another dead key of a layout, which neither other layouts nor `taken` have. */
export const freeKeysym = (id: string, taken: string[]) => command<string>("free_keysym", { id, taken });

/** What a key has to send to type a character. */
export const signFor = (text: string) => command<Sign>("sign_for", { text });

/** What a key sends by its name, such as `F13`. Gives null when nothing is called that. */
export const signNamed = (keysym: string) => command<Sign | null>("sign_named", { keysym });

/** Every character by its name, and the emoji. */
export const allCharacters = () => command<Character[]>("all_characters");

export const openMethod = (id: string) => command<SavedMethod>("open_method", { id });

/** Makes an input method that types nothing yet. */
export const createMethod = (name: string) => command<Made>("create_method", { name });

export const saveMethod = (method: SavedMethod) => command<void>("save_method", { method });

/** Asks for a file with an input method and adds that. Gives null when the person changes their mind. */
export const importMethod = () => command<Made | null>("import_method");

/** Saves an input method where the person says. Gives false when they change their mind. */
export const exportMethod = (id: string) => command<boolean>("export_method", { id });

/** Shows a layout on this shape from now on. */
export const keepShape = (layout: string, shape: Geometry) => command<void>("keep_shape", { layout, shape });

/** Types with this layout from now on, as if no key was held. */
export const tryLayout = (layout: Layout) => command<void>("try_layout", { layout });

/** What a key types, which is nothing when it’s let go. */
export const typeKey = (key: string, down: boolean) => command<string>("type_key", { key, down });

/** Types with this input method from now on, from the start. */
export const tryMethod = (method: Method) => command<void>("try_method", { method });

/** Presses a key after the text `before`: one that types `text`, or else the one named `keysym`. */
export const typeWithMethod = (before: string, text?: string | null, keysym?: string | null) => command<Typed>("type_with_method", { before, text, keysym });

/** Takes one of the choices that are shown. */
export const pickCandidate = (index: number) => command<Typed>("pick_candidate", { index });

/** Everything that was made with Keyboards. */
export const library = topicFromSetup<Library>("library");

/** What the person types with, unless the desktop has no input sources. */
export const sources = topic<Sources>("sources");

export const shapes = topicFromSetup<{ [key in string]: Geometry }>("shapes");

declare module "@lantharos/adler" {
  interface AppMessages {
    "keyboards-accent-pick": {};
    "keyboards-accents": {};
    "keyboards-accents-open": {};
    "keyboards-add-to-sources": {};
    "keyboards-altgr-is-on": {};
    "keyboards-cancel": {};
    "keyboards-character-capital": { "letter": MessageValue };
    "keyboards-character-digit": { "digit": MessageValue };
    "keyboards-character-small": { "letter": MessageValue };
    "keyboards-compose-key": {};
    "keyboards-create": {};
    "keyboards-dead-add-capitals": {};
    "keyboards-dead-all": {};
    "keyboards-dead-capitals-added": { "count": MessageValue };
    "keyboards-dead-capitals-none": {};
    "keyboards-dead-default-name": { "number": MessageValue };
    "keyboards-dead-new": {};
    "keyboards-dead-place": {};
    "keyboards-dead-place-again": {};
    "keyboards-dead-remove": {};
    "keyboards-dead-spacing": {};
    "keyboards-dead-standard": { "keysym": MessageValue; "spelled": MessageValue };
    "keyboards-dead-symbol": {};
    "keyboards-delete": { "kind": MessageValue };
    "keyboards-delete-confirm": {};
    "keyboards-delete-description": {};
    "keyboards-delete-title": { "kind": MessageValue };
    "keyboards-details": {};
    "keyboards-details-title": {};
    "keyboards-entry-after": {};
    "keyboards-entry-keys": {};
    "keyboards-entry-repeated": {};
    "keyboards-entry-text": {};
    "keyboards-export": {};
    "keyboards-import-file": {};
    "keyboards-inspector-edit-dead": {};
    "keyboards-inspector-label": {};
    "keyboards-issue-loop": { "name": MessageValue };
    "keyboards-issue-pairs": { "count": MessageValue; "name": MessageValue };
    "keyboards-issue-repeated": { "character": MessageValue; "count": MessageValue };
    "keyboards-issue-shared": { "key": MessageValue };
    "keyboards-issue-silent": { "count": MessageValue };
    "keyboards-issue-unplaced": { "name": MessageValue };
    "keyboards-issues": {};
    "keyboards-job-altgr": {};
    "keyboards-job-backspace": {};
    "keyboards-job-capslock": {};
    "keyboards-job-compose": {};
    "keyboards-job-ctrl": {};
    "keyboards-job-escape": {};
    "keyboards-job-none": {};
    "keyboards-job-nothing": {};
    "keyboards-job-shiftlock": {};
    "keyboards-job-swapescape": {};
    "keyboards-key-alt": {};
    "keyboards-key-altgr": {};
    "keyboards-key-back": {};
    "keyboards-key-backspace": {};
    "keyboards-key-caps-lock": {};
    "keyboards-key-compose": {};
    "keyboards-key-ctrl": {};
    "keyboards-key-enter": {};
    "keyboards-key-escape": {};
    "keyboards-key-left-alt": {};
    "keyboards-key-menu": {};
    "keyboards-key-print": {};
    "keyboards-key-right-alt": {};
    "keyboards-key-right-ctrl": {};
    "keyboards-key-right-super": {};
    "keyboards-key-shift": {};
    "keyboards-key-space": {};
    "keyboards-key-super": {};
    "keyboards-key-tab": {};
    "keyboards-keyboard": {};
    "keyboards-language": {};
    "keyboards-layout-export-compose": {};
    "keyboards-layout-export-keymap": {};
    "keyboards-layout-export-klc": {};
    "keyboards-layout-export-symbols": {};
    "keyboards-level-alone": {};
    "keyboards-level-altgr": {};
    "keyboards-level-described": { "level": MessageValue; "name": MessageValue };
    "keyboards-level-shift": {};
    "keyboards-level-shift-altgr": {};
    "keyboards-level-short-alone": {};
    "keyboards-level-short-altgr": {};
    "keyboards-level-short-shift": {};
    "keyboards-level-short-shift-altgr": {};
    "keyboards-method-export": {};
    "keyboards-method-learn": {};
    "keyboards-method-page-size": {};
    "keyboards-method-rules-add": {};
    "keyboards-method-rules-empty": {};
    "keyboards-method-sequence-key": {};
    "keyboards-method-sequences-add": {};
    "keyboards-method-sequences-empty": {};
    "keyboards-method-tab-rules": {};
    "keyboards-method-tab-sequences": {};
    "keyboards-method-tab-words": {};
    "keyboards-method-words-add": {};
    "keyboards-method-words-empty": {};
    "keyboards-more": {};
    "keyboards-name": {};
    "keyboards-new-layout": {};
    "keyboards-new-layout-default-name": { "name": MessageValue };
    "keyboards-new-layout-search": {};
    "keyboards-new-layout-start-from": {};
    "keyboards-new-method": {};
    "keyboards-no-matches": {};
    "keyboards-own-caps": {};
    "keyboards-own-comp": {};
    "keyboards-own-lalt": {};
    "keyboards-own-prsc": {};
    "keyboards-own-ralt": {};
    "keyboards-own-rctl": {};
    "keyboards-own-rwin": {};
    "keyboards-own-sclk": {};
    "keyboards-pair-add": {};
    "keyboards-pair-key": {};
    "keyboards-pair-lead-into": { "name": MessageValue };
    "keyboards-pair-leads-into": { "name": MessageValue };
    "keyboards-pair-make-text": {};
    "keyboards-pair-makes": {};
    "keyboards-pair-no-key": {};
    "keyboards-pair-no-result": {};
    "keyboards-pair-one-key": {};
    "keyboards-pair-options": {};
    "keyboards-pair-repeated": { "key": MessageValue };
    "keyboards-pair-search": {};
    "keyboards-pair-untypeable": { "key": MessageValue };
    "keyboards-picker": {};
    "keyboards-picker-named": { "keysym": MessageValue };
    "keyboards-picker-search": {};
    "keyboards-place-alt": {};
    "keyboards-place-caps": {};
    "keyboards-place-lalt": {};
    "keyboards-place-menu": {};
    "keyboards-place-ralt": {};
    "keyboards-place-rctrl": {};
    "keyboards-place-rwin": {};
    "keyboards-placing": { "name": MessageValue };
    "keyboards-redo": {};
    "keyboards-remove": {};
    "keyboards-remove-from-sources": {};
    "keyboards-results-empty": {};
    "keyboards-saved": {};
    "keyboards-search": {};
    "keyboards-sequences-after": {};
    "keyboards-settings-none": {};
    "keyboards-settings-starts-from": {};
    "keyboards-shape": { "shape": MessageValue };
    "keyboards-short-name": {};
    "keyboards-sidebar-layouts": {};
    "keyboards-sidebar-methods": {};
    "keyboards-symbol-compose": {};
    "keyboards-symbol-dead-own": { "name": MessageValue };
    "keyboards-symbol-dead-standard": { "name": MessageValue };
    "keyboards-symbol-nothing": {};
    "keyboards-tabs": {};
    "keyboards-try-candidates": {};
    "keyboards-try-candidates-page": { "first": MessageValue; "last": MessageValue; "total": MessageValue };
    "keyboards-try-clear": {};
    "keyboards-try-layout-placeholder": {};
    "keyboards-try-method-placeholder": {};
    "keyboards-undo": {};
    "keyboards-view-copy": {};
    "keyboards-view-edit": {};
    "keyboards-welcome": {};
    "keyboards-welcome-layout": {};
    "keyboards-welcome-method": {};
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

export type AltGr = "ralt" | "lalt" | "alt" | "rctrl" | "menu" | "rwin" | "caps";

export type CapsLock = "capslock" | "shiftlock" | "escape" | "swapescape" | "backspace" | "ctrl" | "none";

export type Character = {
  text: string,
  name: string,
};

export type ComposeKey = "none" | "ralt" | "rctrl" | "menu" | "rwin" | "caps" | "sclk" | "prsc";

export type DeadKey = {
  keysym: string,
  name: string,
  symbol: string,
  spacing: string,
  pairs: Pair[],
};

export type Entry = {
  keys: string,
  text: string,
};

/** How the keys of a keyboard are arranged. */
export type Geometry = "ansi" | "iso" | "jis";

/** What came of the files that were opened. */
export type Imported = {
  made: Made[],
  /** Why others couldn’t be read. */
  problems: string[],
};

export type Kind = "layout" | "method";

export type Layout = {
  id: string,
  name: string,
  short: string,
  language: string,
  /** The layout it was made out of, which fills in the keys it leaves alone. */
  base: string | null,
  keys: { [key in string]: [Sign, Sign, Sign, Sign] },
  /** Its own dead keys. */
  dead: DeadKey[],
  options: Options,
};

export type LayoutEntry = {
  id: string,
  name: string,
  short: string,
  language: string,
};

/** A kind of file a layout can be saved as. */
export type LayoutFormat = "symbols" | "keymap" | "compose" | "klc";

/** Everything that was made with Keyboards, by name. */
export type Library = {
  layouts: LayoutEntry[],
  methods: MethodEntry[],
};

/** Something that was made with Keyboards. */
export type Made = {
  kind: Kind,
  id: string,
};

export type Method = {
  name: string,
  label: string,
  language: string,
  candidates: number,
  learn: boolean,
  compose: string,
  rules: Rule[],
  words: Entry[],
  sequences: Entry[],
};

export type MethodEntry = {
  id: string,
  name: string,
  label: string,
  language: string,
};

export type Options = {
  altgr: AltGr,
  compose: ComposeKey,
  caps: CapsLock,
};

export type Pair = {
  base: string,
  text: string,
  /** The dead key that waits for another key instead of typing something. */
  next?: string,
};

export type Rule = {
  keys: string,
  text: string,
  after?: string,
};

/** An input method and the name of its file. */
export type SavedMethod = {
  id: string,
} & Method;

/** What a key types on one of its levels. */
export type Sign = {
  keysym: string,
  text: string,
  kind: SignKind,
};

export type SignKind = "empty" | "character" | "dead" | "compose" | "function";

/** What the person types with. */
export type Sources = {
  /** Every layout, the main one first. */
  layouts: string[],
  /** The input methods that were made with Keyboards. */
  methods: string[],
};

/** A dead key every layout can have, and what the system makes of it. */
export type StandardDeadKey = {
  keysym: string,
  symbol: string,
  spacing: string,
  pairs: Pair[],
};

/** What an input method made of a key. */
export type Typed = {
  /** Whether the key was for the input method, and does nothing else. */
  handled: boolean,
  commit: string,
  preedit: string,
  /** The choices there’s room for. */
  candidates: string[],
  selected: number,
  first: number,
  total: number,
};

/** A layout to look at. */
export type Viewed = {
  layout: Layout,
  /** Whether it was made here, and can be changed. */
  custom: boolean,
};
