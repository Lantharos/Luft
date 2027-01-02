// Written by Adler from the app's Rust code.

import { command, event, topic, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** Follows the machines, which ends when they can't be reached. */
export const follow = () => command<void>("follow");

/** Keeps the pictures of the machines and what they use fresh, or stops to. */
export const watch = (watching: boolean) => command<void>("watch", { watching });

/** What this computer can give a machine. */
export const host = () => command<Host>("host");

/** Lets the person choose a disc image to start a machine from. */
export const chooseDisc = () => command<string | null>("choose_disc");

export const createMachine = (machine: NewMachine) => command<string>("create_machine", { machine });

export const changeMachine = (id: string, change: Change) => command<void>("change_machine", { id, change });

export const deleteMachine = (id: string) => command<void>("delete_machine", { id });

/** Makes another machine from this one. */
export const forkMachine = (id: string, name: string) => command<string>("fork_machine", { id, name });

/** Makes a machine of your own out of one an agent made. */
export const takeOver = (id: string) => command<void>("take_over", { id });

/** Starts a machine, or wakes it. */
export const startMachine = (id: string) => command<void>("start_machine", { id });

/** Shuts a machine down, or turns it off right away with `force`. */
export const stopMachine = (id: string, force: boolean) => command<void>("stop_machine", { id, force });

export const restartMachine = (id: string) => command<void>("restart_machine", { id });

export const pauseMachine = (id: string) => command<void>("pause_machine", { id });

export const resumeMachine = (id: string) => command<void>("resume_machine", { id });

/** Keeps what runs in a machine, and turns it off. */
export const sleepMachine = (id: string) => command<void>("sleep_machine", { id });

export const takeSnapshot = (id: string, name: string) => command<string>("take_snapshot", { id, name });

export const restoreSnapshot = (id: string, snapshot: string) => command<void>("restore_snapshot", { id, snapshot });

/** Makes another machine from a snapshot of this one. */
export const forkSnapshot = (id: string, snapshot: string, name: string) => command<string>("fork_snapshot", { id, snapshot, name });

export const deleteSnapshot = (id: string, snapshot: string) => command<void>("delete_snapshot", { id, snapshot });

/** Types the password of the machine's account where its system asks for it. */
export const typePassword = (id: string) => command<void>("type_password", { id });

/** Loads the pictures of the snapshots that are on the screen, and lets go of the others. */
export const loadSnapshots = (wanted: Shown) => command<void>("load_snapshots", { wanted });

/** Loads the whole screen of a snapshot, and lets go of the one before. */
export const lookAt = (look?: Look | null) => command<void>("look_at", { look });

/** Shows a machine in the window's screen, or nothing. */
export const showScreen = (machine?: string | null) => command<void>("show_screen", { machine });

/** Opens a window for one machine. It has a program of its own, so it stays when this one closes. */
export const popOut = (id: string, name: string) => command<void>("pop_out", { id, name });

/** Every machine, the oldest first. */
export const machines = topic<Machine[]>("machines");

/** Why the machines can't be reached. */
export const failure = topic<string | null>("failure");

/** The machines that have a picture, which is the frame `machine:` with their id. */
export const pictured = topicFromSetup<string[]>("pictured");

/** The snapshot whose whole screen is there, which is the frame `looked:` with its key. */
export const looked = topicFromSetup<Look | null>("looked");

/** The size of the machine's screen in its own pixels, once it's here. */
export const screen = topicFromSetup<Size | null>("screen");

/** The pointer of a machine that moves it itself. */
export const pointer = topicFromSetup<Pointer | null>("pointer");

/** The machine the window belongs to, when it isn't Terrarium's main one. */
export const only = topicFromSetup<string | null>("only");

/** The machine's screen ended, which it also does when another window takes it. */
export const onEnded = event<null>("ended");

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
    "terrarium-choose-disc": {};
    "terrarium-create": {};
    "terrarium-delete": {};
    "terrarium-delete-action": {};
    "terrarium-delete-detail": {};
    "terrarium-delete-snapshot": {};
    "terrarium-delete-snapshot-action": {};
    "terrarium-delete-snapshot-detail": {};
    "terrarium-delete-snapshot-title": { "name": MessageValue };
    "terrarium-delete-title": { "name": MessageValue };
    "terrarium-disc-images": {};
    "terrarium-disc-not-local": {};
    "terrarium-disk": { "used": MessageValue; "size": MessageValue };
    "terrarium-force-off": {};
    "terrarium-fork": {};
    "terrarium-fork-action": {};
    "terrarium-fork-name": { "name": MessageValue };
    "terrarium-fork-title": {};
    "terrarium-fresh": {};
    "terrarium-graphics": {};
    "terrarium-graphics-action": {};
    "terrarium-graphics-detail": {};
    "terrarium-graphics-title": {};
    "terrarium-kind": {};
    "terrarium-kind-disc": {};
    "terrarium-kind-luft": {};
    "terrarium-kind-windows": {};
    "terrarium-machines": {};
    "terrarium-memory": {};
    "terrarium-more": {};
    "terrarium-new": {};
    "terrarium-nightly": {};
    "terrarium-no-limit": {};
    "terrarium-now": {};
    "terrarium-pause": {};
    "terrarium-pick-disc": {};
    "terrarium-pop-out": {};
    "terrarium-power": {};
    "terrarium-processors": {};
    "terrarium-release": {};
    "terrarium-rename": {};
    "terrarium-rename-action": {};
    "terrarium-rename-title": {};
    "terrarium-reserve": {};
    "terrarium-restart": {};
    "terrarium-restore": {};
    "terrarium-restore-action": {};
    "terrarium-restore-detail": { "name": MessageValue };
    "terrarium-restore-title": { "name": MessageValue };
    "terrarium-resume": {};
    "terrarium-seamless": {};
    "terrarium-settings": {};
    "terrarium-settings-off": {};
    "terrarium-shut-down": {};
    "terrarium-sleep": {};
    "terrarium-snapshot": {};
    "terrarium-snapshot-fork": {};
    "terrarium-snapshots-open": {};
    "terrarium-snapshots-title": {};
    "terrarium-stable": {};
    "terrarium-start": {};
    "terrarium-state-asleep": {};
    "terrarium-state-off": {};
    "terrarium-state-paused": {};
    "terrarium-state-preparing": {};
    "terrarium-state-problem": {};
    "terrarium-state-running": {};
    "terrarium-state-saving": {};
    "terrarium-state-starting": {};
    "terrarium-state-stopping": {};
    "terrarium-step-downloading": { "percent": MessageValue };
    "terrarium-step-installing": { "percent": MessageValue };
    "terrarium-step-warming": {};
    "terrarium-storage": {};
    "terrarium-take-over": {};
    "terrarium-this-build": {};
    "terrarium-turn-off": {};
    "terrarium-turn-off-asleep": {};
    "terrarium-turn-off-detail": {};
    "terrarium-turn-off-title": { "name": MessageValue };
    "terrarium-type-password": {};
    "terrarium-unreachable": {};
    "terrarium-up-to": { "amount": MessageValue };
    "terrarium-using": { "amount": MessageValue };
    "terrarium-version": {};
    "terrarium-wake": {};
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

export type Account = {
  user: string,
  password: string,
};

export type Change = {
  name?: string | null,
  limits?: Limits | null,
  graphics?: Graphics | null,
  fresh?: boolean | null,
  /** A new disc to start from, or an empty string to take it out. */
  disc?: string | null,
  seamless?: boolean | null,
};

export type Disk = {
  used: number,
  size: number,
};

/**
 * How a machine draws. Standard machines can sleep, take snapshots with
 * what's running and start from a warm template; accelerated ones get the
 * computer's graphics card through Venus and start from cold. Windows gets
 * it only when the machine is made, and then runs in test mode.
 */
export type Graphics = "standard" | "accelerated";

export type Host = {
  /** The memory a machine sees unless it's limited, the most a limit can be. */
  memoryMb: number,
  processors: number,
  /** Luft images built on this computer, newest first. */
  images: string[],
  /** Whether machines can get this computer's graphics card. */
  graphics: boolean,
};

export type Kind = "luft" | "windows" | "disc";

export type Limits = {
  memory: Memory,
  /**
   * The most processor time it gets, in whole processors. It sees every
   * processor of the computer either way.
   */
  processors: number | null,
};

/** A snapshot that fills the window. */
export type Look = {
  machine: string,
  snapshot: string,
};

export type Machine = {
  id: string,
  name: string,
  kind: Kind,
  image: string | null,
  disc: string | null,
  state: State,
  origin: Origin,
  /** The command an agent is running in the machine right now. */
  activity: string | null,
  limits: Limits,
  /** While it runs, refreshed while an app watches. */
  usage: Usage | null,
  disk: Disk,
  graphics: Graphics,
  fresh: boolean,
  /** Whether the guest agent answers, so commands and files work. */
  ready: boolean,
  snapshots: Snapshot[],
  preparing: Preparing | null,
  problem: string | null,
  account: Account | null,
  created: number,
  /**
   * For Windows: whether its apps open as windows on your desktop instead
   * of inside the machine's screen.
   */
  seamless: boolean,
};

/** How much of the computer's memory a machine takes. */
export type Memory =
/**
 * What it needs, up to most of the computer's memory, giving back what
 * it frees, the way an app does.
 */
{ kind: "shared" } |
/** What it needs, up to `mb`. */
{ kind: "capped"; mb: number } |
/**
 * Exactly `mb`, set aside for it alone before it starts and never
 * swapped out.
 */
{ kind: "reserved"; mb: number };

export type NewMachine = {
  name?: string | null,
  kind?: Kind | null,
  /** For Luft: nightly, stable, or an image such as localhost/luft:45. */
  image?: string | null,
  /**
   * For a disc image: the .iso to start from. For Windows: an installation
   * disc to use instead of downloading one from Microsoft.
   */
  disc?: string | null,
  limits?: Limits,
  diskGb?: number | null,
  graphics?: Graphics | null,
  fresh?: boolean,
  /** The agent the machine is made for, when an agent makes it. */
  agent?: string | null,
};

/**
 * Who a machine belongs to. Machines an agent made stay its own, so it can
 * drive and delete them; yours need you to approve what an agent does to them.
 */
export type Origin = { kind: "you" } | { kind: "agent"; name: string };

/** Where a machine that moves its own pointer draws it, in its pixels. */
export type Pointer = {
  x: number,
  y: number,
  width: number,
  height: number,
};

export type Preparing = {
  step: Step,
  fraction: number | null,
};

/** The snapshots of one machine whose pictures are on the screen. */
export type Shown = {
  machine: string,
  snapshots: string[],
};

export type Size = {
  width: number,
  height: number,
};

export type Snapshot = {
  id: string,
  name: string,
  created: number,
  memory: boolean,
};

export type State = "preparing" | "off" | "starting" | "running" | "paused" | "saving" | "asleep" | "stopping";

export type Step = "downloading" | "installing" | "warming";

/** What a running machine takes from the computer right now. */
export type Usage = {
  /** Bytes of memory. */
  memory: number,
  /** Processor time, in processors: 1.5 is one and a half kept busy. */
  processors: number,
};
