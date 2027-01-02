import type { App } from "../../shared/types";

export type Access = {
  stores: AppStore[];
  history: AccessEvent[];
};

export type AccessEvent = {
  time: number;
  app: string;
  action: Action;
  what: string;
};

export type Action = "read" | "saved" | "deleted" | "denied" | "signed";

export type AppStore = {
  secrets: number;
} & Identity;

export type AuthorizedKey = {
  kind: string;
  comment: string;
  fingerprint: string;
};

export type Chip = "ready" | "missing" | "unsupported" | "disabled" | "failing" | "no-pcr-bank" | "unavailable";

export type CrashReportsState = {
  available: boolean;
  choice: string;
};

export type HostKey = {
  kind: string;
  fingerprint: string;
};

export type Identity = {
  key: string;
  name: string;
  id: string | null;
  icon: string | null;
};

export type KeyKind = "mldsa44-ed25519" | "ed25519" | "ecdsa";

export type Keyring = {
  ssh: Ssh | null;
} & KeyringStatus;

export type KeyringStatus = {
  locked: boolean;
  tpmSealed: boolean;
  fingerprintUnlock: boolean;
  pin: boolean;
  itemCount: number;
  chip: Chip;
  lockWithScreen: boolean;
};

export type RemoteLogin = {
  enabled: boolean;
  passwordLogin: boolean;
  publicNetworks: boolean;
  accounts: string[];
  hostKeys: HostKey[];
  hostname: string;
};

export type Shared = {
  id: string;
  app: App | null;
  program: string | null;
  kind: SharedKind;
  since: number;
  remembered: boolean;
  active: boolean;
};

export type SharedKind =
  "screen" | "control" | "input" | "windows-private" | "windows-see" | "windows-use" | "windows-record";

export type Ssh = {
  socket: string;
  chipKeys: boolean;
  keys: SshKey[];
};

export type SshKey = {
  fingerprint: string;
  name: string;
  kind: KeyKind | null;
  chip: boolean;
  confirm: boolean;
  added: number;
  loaded: boolean;
};

export type SshSession = {
  id: string;
  account: string;
  address: string;
  since: number;
};

export type UsbDevice = {
  id: string;
  name: string;
};

export type UsbMode = "off" | "while-locked" | "no-drives" | "known-only";

export type UsbProtection = {
  mode: UsbMode;
  waiting: UsbDevice[];
  trusted: UsbDevice[];
};
