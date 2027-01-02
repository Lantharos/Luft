import { command, event, topic, type Progress } from "./sample/app.ts";
import type { Joining, Member, Stick } from "@luft/organization/types";

export type Phase = "live" | "handover" | "unclaimed" | "first-boot" | "installed";
export type Stage = "idle" | "preparing" | "copying" | "waiting" | "configuring" | "finished" | "failed";
export interface InstallerState {
  phase: Phase;
  stage: Stage;
  progress: number;
  error: string;
  secureBootCode: string;
  erased: boolean;
  early: boolean;
}
export interface TrustState {
  secureBoot: "on" | "off" | "setup" | "unsupported";
  key: "none" | "pending" | "enrolled";
  keyAvailable: boolean;
}
export interface NewNetwork {
  connection: string;
  name: string;
}
export interface EncryptionPolicy {
  "trusted-startup-required": boolean;
  "recovery-key-required": boolean;
}
export interface Computer {
  phase: Phase;
  nvidia: boolean;
  portable: boolean;
  fingerprint: boolean;
  securityKey: boolean;
  /** Whether Meet Luft started this from Windows, rather than a USB stick. */
  fromWindows: boolean;
  onCable: boolean;
  encryption: EncryptionPolicy;
  trust: TrustState | null;
  newNetworks: NewNetwork[];
  /** The organization this computer belongs to already. */
  organization: string | null;
}

export interface Space {
  offset: number;
  size: number;
}
export interface WindowsVolume {
  block: string;
  offset: number;
  size: number;
  used: number;
  smallest: number;
  room: number;
  version: string | null;
  fastStartup: boolean;
  universalClock: boolean;
  bluetooth: number;
  blocked: "bitlocker" | "hibernated" | "dirty" | "full" | null;
}
export interface Drive {
  block: string;
  device: string;
  name: string;
  size: number;
  kind: "nvme" | "ssd" | "hdd" | "usb" | "card" | "optical" | "image";
  removable: boolean;
  blocked: "running" | "read-only" | "too-small" | null;
  partitions: number;
  esp: Space | null;
  startupSpace: number;
  windows: WindowsVolume | null;
  /** The names of the Linux systems installed on it. */
  linux: string[];
  free: Space[];
  meet: boolean;
}
export interface Keyboard {
  layout: string;
  variant: string;
}
export interface Hints {
  locale: string | null;
  language: string | null;
  keyboards: Keyboard[];
  timezone: string | null;
}
export interface MeetSurvey {
  drive: string;
  space: Space | null;
  otherDrive: boolean;
  movingBox: boolean;
}
export interface Survey {
  drives: Drive[];
  hints: Hints;
  smallestSystem: number;
  meet: MeetSurvey | null;
}
export interface MovingBox {
  bytes: number;
  fullName: string | null;
  userName: string | null;
}
export type Target =
  | { kind: "whole"; drive: string }
  | { kind: "alongside"; drive: string; size: number }
  | { kind: "free"; drive: string; offset: number };
export interface WindowsChoices {
  fastStartupOff: boolean;
  universalClock: boolean;
  bluetooth: boolean;
}
export interface InstallPlan {
  target: Target;
  variant: string;
  windows: WindowsChoices;
  forSomeoneElse: boolean;
  /** An organization’s enrollment file the new system joins. */
  organization: string | null;
}
export interface Regional {
  locale: string;
  keyboard: Keyboard;
  timezone: string;
  hostname: string;
}
export interface Account {
  name: string;
  fullName: string;
  password: string;
  recoveryKey: string;
}

export interface KeyboardLayout extends Keyboard {
  name: string;
}
export interface Zone {
  id: string;
  city: string;
  code: string;
}
export interface Catalog {
  keyboards: KeyboardLayout[];
  zones: Zone[];
}

export type Security = "open" | "owe" | "wep" | "psk" | "sae" | "enterprise";
export interface WifiNetwork {
  ssid: string;
  strength: number;
  security: Security;
  saved: string | null;
  joined: boolean;
  state: "connected" | "connecting" | "disconnected" | "unplugged";
}
export interface Wifi {
  device: string;
  enabled: boolean;
  hardwareEnabled: boolean;
  networks: WifiNetwork[];
}
export interface Wired {
  device: string;
  state: WifiNetwork["state"];
}
export interface Network {
  wifi: Wifi | null;
  wired: Wired[];
}
export interface Failure {
  path: string;
  name: string;
  reason: "password" | "other";
}
export interface Enterprise {
  method: "peap" | "ttls" | "tls";
  inner: string;
  identity: string;
  anonymousIdentity: string;
  caCertificate: string | null;
  systemCertificates: boolean;
  domain: string;
  clientCertificate: string | null;
  privateKey: string | null;
}
export interface Join {
  device: string;
  ssid: string;
  security: Security;
  password?: string;
  hidden?: boolean;
  enterprise?: Enterprise | null;
  saved?: string | null;
}

export interface KeyDrive {
  block: string;
  name: string;
  size: number;
}
export interface Fingerprints {
  swipe: boolean;
  stages: number;
  enrolled: string[];
}
export interface EnrollProgress {
  result: string;
  done: boolean;
}
export interface FoundSecurityKey {
  found: boolean;
  hasPin: boolean;
  checksFingerprints: boolean;
}
export type SignInChange = { outcome: "done" } | { outcome: "refused"; refusal: string };

export const computer = topic<Computer>("computer") as () => Computer;
export const installer = topic<InstallerState>("installer");
export const networks = topic<Network>("networks");
export const onNetworkFailed = event<Failure>("network-failed");
export const stick = topic<Stick | null>("stick");
export const keyDrives = topic<KeyDrive[]>("key-drives");
export const onBattery = topic<boolean>("on-battery");

export const survey = () => command<Survey>("survey");
export const install = (plan: InstallPlan) => command<void>("install", { plan });
export const configure = (regional: Regional) => command<void>("configure", { regional });
export const openMovingBox = (code: string) => command<MovingBox>("open_moving_box", { code });
export const createAccount = (account: Account) => command<void>("create_account", { account });
export const claim = (regional: Regional, account: Account) => command<void>("claim", { regional, account });
export const setNetworkType = (connection: string, kind: "home" | "public") =>
  command<void>("set_network_type", { connection, kind });
export const finishFirstBoot = () => command<void>("finish_first_boot");
export const leaveToOwner = () => command<void>("leave_to_owner");
export const enrollSigningKey = () => command<string>("enroll_signing_key");
export const recoveryKey = () => command<string>("recovery_key");
export const printKey = (key: string) => command<boolean>("print_key", { key });
export const saveKey = (key: string, block: string) => command<string>("save_key", { key, block });
export const catalog = () => command<Catalog>("catalog");
/** What a keyboard’s letter keys type, from the top left. */
export const letters = (layout: string, variant: string) => command<string>("letters", { layout, variant });
export const locate = () => command<string | null>("locate");
export const setKeyboard = (layout: string, variant: string) => command<void>("set_keyboard", { layout, variant });
export const setZone = (zone: string) => command<void>("set_zone", { zone });
export const useLanguage = (language: string) => command<void>("use_language", { language });
export const countryWithoutFormats = () => command<string | null>("country_without_formats");
export const setFormats = (region: string) => command<void>("set_formats", { region });
export const openNetworks = () => command<void>("open_networks");
export const closeNetworks = () => command<void>("close_networks");
export const setWifi = (enabled: boolean) => command<void>("set_wifi", { enabled });
export const joinWifi = (join: Join) => command<void>("join_wifi", { join });
export const activateWifi = (connection: string, device: string) =>
  command<void>("activate_wifi", { connection, device });
export const joinWithCode = (code: string) => command<Joining>("join_with_code", { code });
export const fingerprints = () => command<Fingerprints | null>("fingerprints");
export const addFingerprint = (finger: string, progress: Progress<EnrollProgress>) =>
  command<void>("add_fingerprint", { finger, progress });
export const stopFingerprint = () => command<void>("stop_fingerprint");
export const waitForSecurityKey = () => command<FoundSecurityKey>("wait_for_security_key");
export const addSecurityKey = (pin: string, touch: Progress<number>) =>
  command<SignInChange>("add_security_key", { pin, touch });
export const openDisks = () => command<void>("open_disks");
export const restart = () => command<void>("restart");
export const shutDown = () => command<void>("shut_down");
export type { Joining, Member, Stick };
