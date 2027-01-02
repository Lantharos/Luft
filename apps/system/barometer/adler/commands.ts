// Written by Adler from the app's Rust code.

import { command, event, topic, topicFromSetup, type MessageValue } from "@lantharos/adler";

/** Measures what the window shows, and nothing while it can’t be seen. */
export const measure = (view: View) => command<void>("measure", { view });

export const changeSettings = (settings: Settings) => command<void>("change_settings", { settings });

/** Ends, pauses or resumes an app or processes. */
export const signal = (target: Target, signal: Signal) => command<void>("signal", { target, signal });

/** Asks an app to quit, and ends it when it hasn’t after a while. */
export const stop = (app: string) => command<void>("stop", { app });

/** Changes how much processor time an app or processes get, from -20 for the most to 19. */
export const setPriority = (target: Target, nice: number) => command<void>("set_priority", { target, nice });

/** Everything the system knows about a process. */
export const details = (pid: number) => command<Details>("details", { pid });

/** Opens an app by its key. */
export const openApp = (app: string) => command<void>("open_app", { app });

/** What the computer has that can be measured. */
export const devices = topic<Devices>("devices");

/** How Barometer measures and shows it. */
export const settings = topicFromSetup<Settings>("settings");

/** Another moment was measured. */
export const onMeasured = event<Moment>("measured");

declare module "@lantharos/adler" {
  interface AppMessages {
    "barometer-apps-title": {};
    "barometer-battery-charge": {};
    "barometer-battery-cycles": {};
    "barometer-battery-energy-design": {};
    "barometer-battery-health": {};
    "barometer-battery-health-detail": {};
    "barometer-battery-named": { "name": MessageValue };
    "barometer-battery-remaining": { "duration": MessageValue };
    "barometer-battery-state-charging": {};
    "barometer-battery-state-discharging": {};
    "barometer-battery-state-full": {};
    "barometer-battery-state-not-charging": {};
    "barometer-battery-status": {};
    "barometer-battery-technology": {};
    "barometer-battery-title": {};
    "barometer-battery-until-full": { "duration": MessageValue };
    "barometer-battery-voltage": {};
    "barometer-cancel": {};
    "barometer-column-command": {};
    "barometer-column-cpu": {};
    "barometer-column-decoder": {};
    "barometer-column-encoder": {};
    "barometer-column-gpu": {};
    "barometer-column-memory": {};
    "barometer-column-name": {};
    "barometer-column-nice": {};
    "barometer-column-pid": {};
    "barometer-column-read": {};
    "barometer-column-read-total": {};
    "barometer-column-started": {};
    "barometer-column-state": {};
    "barometer-column-threads": {};
    "barometer-column-time": {};
    "barometer-column-user": {};
    "barometer-column-vram": {};
    "barometer-column-write": {};
    "barometer-column-write-total": {};
    "barometer-cpu-architecture": {};
    "barometer-cpu-cache": { "kind": MessageValue; "level": MessageValue };
    "barometer-cpu-core": { "number": MessageValue };
    "barometer-cpu-cores": {};
    "barometer-cpu-cores-title": {};
    "barometer-cpu-cores-value": { "cores": MessageValue; "threads": MessageValue };
    "barometer-cpu-frequency-range": {};
    "barometer-cpu-load": {};
    "barometer-cpu-load-before": { "five": MessageValue; "fifteen": MessageValue };
    "barometer-cpu-scaling": {};
    "barometer-cpu-sockets": {};
    "barometer-cpu-speed": {};
    "barometer-cpu-switches": {};
    "barometer-cpu-title": {};
    "barometer-cpu-uptime": {};
    "barometer-cpu-utilization": {};
    "barometer-cpu-virtualization": {};
    "barometer-details": {};
    "barometer-details-address-space": {};
    "barometer-details-cgroup": {};
    "barometer-details-command-line": {};
    "barometer-details-cpu": {};
    "barometer-details-disk": {};
    "barometer-details-folder": {};
    "barometer-details-mapped": {};
    "barometer-details-memory": {};
    "barometer-details-oom": {};
    "barometer-details-open-files": {};
    "barometer-details-parent": {};
    "barometer-details-parent-named": { "name": MessageValue; "pid": MessageValue };
    "barometer-details-private": {};
    "barometer-details-process": { "pid": MessageValue };
    "barometer-details-program": {};
    "barometer-details-resident": {};
    "barometer-details-runs-in": {};
    "barometer-details-shared": {};
    "barometer-details-started": { "date": MessageValue; "duration": MessageValue };
    "barometer-details-state-idle": {};
    "barometer-details-state-paused": {};
    "barometer-details-state-running": {};
    "barometer-details-state-sleeping": {};
    "barometer-details-state-traced": {};
    "barometer-details-state-waiting": {};
    "barometer-details-state-zombie": {};
    "barometer-details-swapped": {};
    "barometer-details-switches": {};
    "barometer-drive-busy": {};
    "barometer-drive-capacity": {};
    "barometer-drive-device": {};
    "barometer-drive-kind": {};
    "barometer-drive-kind-emmc": {};
    "barometer-drive-kind-encrypted": {};
    "barometer-drive-kind-hdd": {};
    "barometer-drive-kind-loop": {};
    "barometer-drive-kind-mapper": {};
    "barometer-drive-kind-nvme": {};
    "barometer-drive-kind-optical": {};
    "barometer-drive-kind-raid": {};
    "barometer-drive-kind-sd": {};
    "barometer-drive-kind-ssd": {};
    "barometer-drive-kind-usb": {};
    "barometer-drive-kind-virtual": {};
    "barometer-drive-kind-zram": {};
    "barometer-drive-metadata-full": {};
    "barometer-drive-mounted": {};
    "barometer-drive-read-only": {};
    "barometer-drive-removable": {};
    "barometer-drive-space": {};
    "barometer-drive-speed": {};
    "barometer-drive-used": {};
    "barometer-drive-waiting": {};
    "barometer-drive-waiting-apps": {};
    "barometer-driver": {};
    "barometer-each-second": {};
    "barometer-end-app": {};
    "barometer-end-process": {};
    "barometer-fold": {};
    "barometer-force-quit": {};
    "barometer-free": {};
    "barometer-gpu-clock": {};
    "barometer-gpu-engines": {};
    "barometer-gpu-engines-detail": { "decode": MessageValue; "encode": MessageValue };
    "barometer-gpu-fan": {};
    "barometer-gpu-integrated": {};
    "barometer-gpu-link": {};
    "barometer-gpu-memory-clock": {};
    "barometer-gpu-power": {};
    "barometer-gpu-slot": {};
    "barometer-gpu-usage": {};
    "barometer-group-apps": {};
    "barometer-group-background": {};
    "barometer-group-system": {};
    "barometer-manufacturer": {};
    "barometer-memory-apps": {};
    "barometer-memory-apps-detail": {};
    "barometer-memory-available": {};
    "barometer-memory-cache": {};
    "barometer-memory-cached": {};
    "barometer-memory-committed": {};
    "barometer-memory-committed-detail": {};
    "barometer-memory-composition": {};
    "barometer-memory-dirty": {};
    "barometer-memory-in-use": {};
    "barometer-memory-installed": { "size": MessageValue };
    "barometer-memory-kernel": {};
    "barometer-memory-shared": {};
    "barometer-memory-system": {};
    "barometer-memory-title": {};
    "barometer-menu-copy-command": {};
    "barometer-menu-details": {};
    "barometer-menu-end": {};
    "barometer-menu-pause": {};
    "barometer-menu-priority": {};
    "barometer-menu-resume": {};
    "barometer-model": {};
    "barometer-network-adapter": {};
    "barometer-network-addresses": {};
    "barometer-network-connected": {};
    "barometer-network-disconnected": {};
    "barometer-network-downloaded": {};
    "barometer-network-downloading": {};
    "barometer-network-interface": {};
    "barometer-network-kind-bridge": {};
    "barometer-network-kind-ethernet": {};
    "barometer-network-kind-mobile": {};
    "barometer-network-kind-virtual": {};
    "barometer-network-kind-vpn": {};
    "barometer-network-kind-wifi": {};
    "barometer-network-link-speed": {};
    "barometer-network-mac": {};
    "barometer-network-mtu": {};
    "barometer-network-signal": {};
    "barometer-network-traffic": {};
    "barometer-network-uploaded": {};
    "barometer-network-uploading": {};
    "barometer-note-paused": {};
    "barometer-note-stopping": {};
    "barometer-note-unresponsive": {};
    "barometer-numbered": { "name": MessageValue; "number": MessageValue };
    "barometer-of": { "total": MessageValue };
    "barometer-open": {};
    "barometer-preferences": {};
    "barometer-preferences-bits": {};
    "barometer-preferences-bytes": {};
    "barometer-preferences-celsius": {};
    "barometer-preferences-fahrenheit": {};
    "barometer-preferences-glide": {};
    "barometer-preferences-history": {};
    "barometer-preferences-network": {};
    "barometer-preferences-share": {};
    "barometer-preferences-speed": {};
    "barometer-preferences-speed-fast": {};
    "barometer-preferences-speed-faster": {};
    "barometer-preferences-speed-normal": {};
    "barometer-preferences-speed-slow": {};
    "barometer-preferences-virtual": {};
    "barometer-priority-change": {};
    "barometer-priority-high": {};
    "barometer-priority-highest": {};
    "barometer-priority-low": {};
    "barometer-priority-lowest": {};
    "barometer-priority-niceness": {};
    "barometer-priority-normal": {};
    "barometer-priority-presets": {};
    "barometer-priority-title": { "name": MessageValue };
    "barometer-processes-title": {};
    "barometer-range": { "from": MessageValue; "to": MessageValue };
    "barometer-search": {};
    "barometer-search-empty": { "query": MessageValue };
    "barometer-since-startup": {};
    "barometer-state-dead": {};
    "barometer-state-idle": {};
    "barometer-state-running": {};
    "barometer-state-sleeping": {};
    "barometer-state-stopped": {};
    "barometer-state-traced": {};
    "barometer-state-waiting": {};
    "barometer-state-zombie": {};
    "barometer-stop": {};
    "barometer-stuck-description": {};
    "barometer-stuck-title": { "name": MessageValue };
    "barometer-stuck-wait": {};
    "barometer-swap": {};
    "barometer-swap-cached": {};
    "barometer-swap-compressed": {};
    "barometer-swap-compressed-value": { "stored": MessageValue; "size": MessageValue };
    "barometer-swap-kind-compressed": {};
    "barometer-swap-kind-file": {};
    "barometer-swap-kind-partition": {};
    "barometer-temperature": {};
    "barometer-unfold": {};
    "barometer-up-to": { "value": MessageValue };
    "barometer-used-of": { "used": MessageValue; "total": MessageValue };
    "barometer-view": {};
    "barometer-view-flat": {};
    "barometer-view-grouped": {};
    "barometer-yes": {};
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

export type AppInfo = {
  key: string,
  name: string,
  icon: string | null,
};

export type BatteryInfo = {
  id: string,
  name: string,
  model: string | null,
  manufacturer: string | null,
  technology: string | null,
};

export type BatterySample = {
  id: string,
  charge: number,
  state: string,
  power: number | null,
  energy: number | null,
  energyFull: number | null,
  energyDesign: number | null,
  voltage: number | null,
  cycles: number | null,
  secondsLeft: number | null,
  pluggedIn: boolean,
};

export type Cache = {
  level: number,
  kind: string,
  size: number,
  instances: number,
};

export type Catalog = {
  added: ProcessEntry[],
  removed: number[],
  apps: AppInfo[],
};

export type Compressed = {
  stored: number,
  size: number,
};

export type CpuInfo = {
  name: string,
  logical: number,
  physical: number,
  sockets: number,
  architecture: string,
  virtualization: string | null,
  maxFrequency: number | null,
  minFrequency: number | null,
  governor: string | null,
  caches: Cache[],
};

export type CpuSample = {
  usage: number,
  cores: number[],
  temperature: number | null,
  frequencies?: number[],
  load: [number, number, number],
  threads: number,
  switches: number,
  uptime: number,
};

export type Details = {
  pid: number,
  ppid: number,
  parent: string | null,
  arguments: string[],
  executable: string | null,
  directory: string | null,
  user: string,
  state: string,
  threads: number,
  nice: number,
  started: number,
  cgroup: string,
  container: string | null,
  openFiles: number | null,
  oomScore: number | null,
  resident: number | null,
  anonymous: number | null,
  fileBacked: number | null,
  shared: number | null,
  swap: number | null,
  virtualSize: number | null,
  switches: number | null,
};

export type Devices = {
  cpu: CpuInfo,
  gpus: GpuInfo[],
  drives: DriveInfo[],
  networks: NetworkInfo[],
  batteries: BatteryInfo[],
};

export type Direction = "ascending" | "descending";

export type DriveInfo = {
  id: string,
  name: string,
  model: string | null,
  kind: DriveKind,
  size: number,
  removable: boolean,
  virtual: boolean,
  readOnly: boolean,
};

export type DriveKind = "nvme" | "ssd" | "hdd" | "usb" | "sd" | "emmc" | "optical" | "loop" | "zram" | "mapper" | "encrypted" | "raid" | "virtual";

export type DriveSample = {
  id: string,
  read: number,
  write: number,
  busy: number,
  readTotal: number,
  writeTotal: number,
  temperature: number | null,
  space?: DriveSpace,
};

export type DriveSpace = {
  used: number,
  size: number,
  mounts: string[],
  metadataFull: boolean,
};

export type Entry = {
  key: string,
  name: string,
  icon: string | null,
  group: Group,
  cpu: number,
  memory: number,
  read: number,
  write: number,
  readTotal: number,
  writeTotal: number,
  gpu: number,
  vram: number,
  encoder: number,
  decoder: number,
  processes: number,
  threads: number,
  paused: boolean,
  responding: boolean,
  main: number | null,
  windows: Window[],
};

export type GpuInfo = {
  id: string,
  name: string,
  vendor: string,
  driver: string | null,
  driverVersion: string | null,
  slot: string,
  link: string | null,
  integrated: boolean,
  memoryTotal: number | null,
  powerCap: number | null,
  maxClock: number | null,
  maxMemoryClock: number | null,
};

export type GpuSample = {
  id: string,
  usage: number | null,
  memoryUsed: number | null,
  memoryTotal: number | null,
  temperature: number | null,
  power: number | null,
  clock: number | null,
  memoryClock: number | null,
  encoder: number | null,
  decoder: number | null,
  fan: number | null,
};

export type Group = "apps" | "background" | "system";

export type ListedProcess = {
  pid: number,
  started: number,
};

export type MemorySample = {
  total: number,
  available: number,
  free: number,
  buffers: number,
  cached: number,
  reclaimable: number,
  shared: number,
  dirty: number,
  anon: number,
  kernel: number,
  committed: number,
  swapTotal: number,
  swapFree: number,
  swapCached: number,
  compressed?: Compressed,
  swaps?: SwapDevice[],
};

/** What was measured at one moment. A part that's left out stays as it was. */
export type Moment = {
  tick?: Tick,
  /** The apps and services that waited for a drive, the most affected first. */
  waits?: Wait[],
  /** Every app and service that runs. */
  entries?: Entry[],
  /** What changed about the processes that are listed. */
  catalog?: Catalog,
  /** How much every listed process uses, one after the other. */
  rows?: number[],
};

export type NetworkInfo = {
  id: string,
  name: string,
  kind: NetworkKind,
  virtual: boolean,
  model: string | null,
  vendor: string | null,
  driver: string | null,
  mac: string | null,
};

export type NetworkKind = "wifi" | "ethernet" | "bridge" | "vpn" | "mobile" | "virtual";

export type NetworkLink = {
  connected: boolean,
  speed: number | null,
  mtu: number | null,
  signal: number | null,
  addresses: string[],
};

export type NetworkSample = {
  id: string,
  received: number,
  sent: number,
  receivedTotal: number,
  sentTotal: number,
  link?: NetworkLink,
};

export type ProcessEntry = {
  pid: number,
  ppid: number,
  name: string,
  command: string,
  user: string,
  uid: number,
  app: string | null,
  started: number,
};

export type Settings = {
  /** How often to measure, in milliseconds. */
  interval: number,
  /** How far back graphs reach, in seconds. */
  history: number,
  temperature: Temperature,
  animateGraphs: boolean,
  networkBits: boolean,
  normalizeCpu: boolean,
  showVirtual: boolean,
  flat: boolean,
  columns: string[],
  sort: Sort,
};

export type Signal = "end" | "kill" | "stop" | "continue";

export type Sort = {
  column: string,
  direction: Direction,
};

export type SwapDevice = {
  name: string,
  kind: string,
  size: number,
  used: number,
};

/** An app by its key, or single processes. */
export type Target = ({ app: string }) & { processes?: never } | ({ processes: ListedProcess[] }) & { app?: never };

export type Temperature = "celsius" | "fahrenheit";

export type Tick = {
  time: number,
  cpu: CpuSample,
  memory: MemorySample,
  gpus: GpuSample[],
  /** How much of the last seconds the app or service that waited longest for drives spent waiting, while that is measured. */
  waiting: number | null,
  drives: DriveSample[],
  networks: NetworkSample[],
  batteries: BatterySample[],
};

/** What the window shows, and so what has to be measured. */
export type View = {
  page: string,
  visible: boolean,
  expanded: string[],
  system: boolean,
  everything: boolean,
  disk: boolean,
  gpu: boolean,
};

/** An app or service that waited for a drive in the last seconds. */
export type Wait = {
  key: string,
  name: string,
  icon: string | null,
  share: number,
};

export type Window = {
  pid: number,
  title: string,
  responding: boolean,
};
