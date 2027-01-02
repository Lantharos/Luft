import type { App } from "../../shared/types";

export type AppSound = {
  app: App;
  sound: string;
};

export type AppView = {
  index: number;
  name: string;
  volume: number;
  muted: boolean;
  output: number;
};

export type CardView = {
  index: number;
  description: string;
  profile: string | null;
  profiles: Choice[];
};

export type Choice = {
  name: string;
  description: string;
};

export type DeviceView = {
  index: number;
  name: string;
  description: string;
  volume: number;
  muted: boolean;
  balance: number | null;
  port: string | null;
  ports: Port[];
};

export type Port = {
  detected: boolean;
} & Choice;

export type SoundSet = {
  used: number;
  skipped: string[];
};

export type SoundSnapshot = {
  outputs: DeviceView[];
  inputs: DeviceView[];
  apps: AppView[];
  cards: CardView[];
  defaultOutput: string;
  defaultInput: string;
};
