import type { App } from "../../shared/types";

export type AppAccess = {
  appImage: boolean;
  flatpak: boolean;
  location: boolean | null;
  camera: boolean | null;
  clipboard: boolean | null;
  passwords: Remembered | null;
  fullAccess: boolean;
  folders: string[];
  readOnlyFolders: string[];
  drives: GivenDrive[];
  devices: string[];
  online: boolean;
  downloads: boolean;
  x11: boolean;
  microphone: boolean;
  services: string[];
} & App;

/** A drive an app was given, plugged in or not. */
export type GivenDrive = {
  uuid: string;
  drive: string;
  label: string;
  size: number;
  readOnly: boolean;
  pluggedIn: boolean;
};

/** A drive plugged in now that an app could be given. */
export type PluggedDrive = {
  uuid: string;
  drive: string;
  label: string;
  size: number;
};

export type Remembered = {
  allowed: number;
  total: number;
};

export type SandboxDevice = "usb" | "serial";

export type SandboxSwitch = "internet" | "downloads" | "x11" | "microphone" | "camera";

export type Switchable = "location" | "camera" | "clipboard";
