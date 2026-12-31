export interface AppInfo {
  key: string;
  name: string;
  icon: string | null;
}

export interface BatteryInfo {
  id: string;
  name: string;
  model: string | null;
  manufacturer: string | null;
  technology: string | null;
}

export interface BatterySample {
  id: string;
  charge: number;
  state: string;
  power: number | null;
  energy: number | null;
  energyFull: number | null;
  energyDesign: number | null;
  voltage: number | null;
  cycles: number | null;
  secondsLeft: number | null;
  pluggedIn: boolean;
}

export interface Cache {
  level: number;
  kind: string;
  size: number;
  instances: number;
}

export interface Catalog {
  reset: boolean;
  added: ProcessEntry[];
  removed: number[];
  apps: AppInfo[];
}

export interface Compressed {
  stored: number;
  size: number;
}

export interface CpuInfo {
  name: string;
  logical: number;
  physical: number;
  sockets: number;
  architecture: string;
  virtualization: string | null;
  maxFrequency: number | null;
  minFrequency: number | null;
  governor: string | null;
  caches: Cache[];
}

export interface CpuSample {
  usage: number;
  cores: number[];
  temperature: number | null;
  frequencies?: number[];
  load: [number, number, number];
  threads: number;
  switches: number;
  uptime: number;
}

export interface Details {
  pid: number;
  ppid: number;
  parent: string | null;
  arguments: string[];
  executable: string | null;
  directory: string | null;
  user: string;
  state: string;
  threads: number;
  nice: number;
  started: number;
  cgroup: string;
  container: string | null;
  openFiles: number | null;
  oomScore: number | null;
  resident: number | null;
  anonymous: number | null;
  fileBacked: number | null;
  shared: number | null;
  swap: number | null;
  virtualSize: number | null;
  switches: number | null;
}

export interface Devices {
  cpu: CpuInfo;
  gpus: GpuInfo[];
  drives: DriveInfo[];
  networks: NetworkInfo[];
  batteries: BatteryInfo[];
}

export interface DriveInfo {
  id: string;
  name: string;
  model: string | null;
  kind: DriveKind;
  size: number;
  removable: boolean;
  virtual: boolean;
  readOnly: boolean;
}

export type DriveKind =
  | "nvme"
  | "ssd"
  | "hdd"
  | "usb"
  | "sd"
  | "emmc"
  | "optical"
  | "loop"
  | "zram"
  | "mapper"
  | "encrypted"
  | "raid"
  | "virtual";

export interface DriveSample {
  id: string;
  read: number;
  write: number;
  busy: number;
  readTotal: number;
  writeTotal: number;
  temperature: number | null;
  space?: DriveSpace;
}

export interface DriveSpace {
  used: number;
  size: number;
  mounts: string[];
  metadataFull: boolean;
}

export interface Entry {
  key: string;
  name: string;
  icon: string | null;
  group: Group;
  cpu: number;
  memory: number;
  read: number;
  write: number;
  readTotal: number;
  writeTotal: number;
  gpu: number;
  vram: number;
  encoder: number;
  decoder: number;
  processes: number;
  threads: number;
  paused: boolean;
  responding: boolean;
  main: number | null;
  windows: Window[];
}

export interface GpuInfo {
  id: string;
  name: string;
  vendor: string;
  driver: string | null;
  driverVersion: string | null;
  slot: string;
  link: string | null;
  integrated: boolean;
  memoryTotal: number | null;
  powerCap: number | null;
  maxClock: number | null;
  maxMemoryClock: number | null;
}

export interface GpuSample {
  id: string;
  usage: number | null;
  memoryUsed: number | null;
  memoryTotal: number | null;
  temperature: number | null;
  power: number | null;
  clock: number | null;
  memoryClock: number | null;
  encoder: number | null;
  decoder: number | null;
  fan: number | null;
}

export type Group = "apps" | "background" | "system";

export interface ListedProcess {
  pid: number;
  started: number;
}

export interface MemorySample {
  total: number;
  available: number;
  free: number;
  buffers: number;
  cached: number;
  reclaimable: number;
  shared: number;
  dirty: number;
  anon: number;
  kernel: number;
  committed: number;
  swapTotal: number;
  swapFree: number;
  swapCached: number;
  compressed?: Compressed;
  swaps?: SwapDevice[];
}

export interface NetworkInfo {
  id: string;
  name: string;
  kind: NetworkKind;
  virtual: boolean;
  model: string | null;
  vendor: string | null;
  driver: string | null;
  mac: string | null;
}

export type NetworkKind = "wifi" | "ethernet" | "bridge" | "vpn" | "mobile" | "virtual";

export interface NetworkLink {
  connected: boolean;
  speed: number | null;
  mtu: number | null;
  signal: number | null;
  addresses: string[];
}

export interface NetworkSample {
  id: string;
  received: number;
  sent: number;
  receivedTotal: number;
  sentTotal: number;
  link?: NetworkLink;
}

export interface ProcessEntry {
  pid: number;
  ppid: number;
  name: string;
  command: string;
  user: string;
  uid: number;
  app: string | null;
  started: number;
}

export type Signal = "end" | "kill" | "stop" | "continue";

export interface Snapshot {
  devices: Devices;
  ticks: Tick[];
}

export interface SwapDevice {
  name: string;
  kind: string;
  size: number;
  used: number;
}

export interface Tick {
  time: number;
  cpu: CpuSample;
  memory: MemorySample;
  gpus: GpuSample[];
  waiting: number | null;
  drives: DriveSample[];
  networks: NetworkSample[];
  batteries: BatterySample[];
}

export interface Wait {
  key: string;
  name: string;
  icon: string | null;
  share: number;
}

export interface Window {
  pid: number;
  title: string;
  responding: boolean;
}
