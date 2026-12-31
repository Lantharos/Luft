export type Battery = {
  level: number;
  charge: Charge;
  untilFull: number;
  untilEmpty: number;
  rate: number | null;
  capacity: Capacity | null;
  cycles: number[];
  limit: ChargeLimit | null;
};

export type Capacity = {
  full: number;
  design: number;
};

export type Charge = "charging" | "discharging" | "empty" | "full" | "not-charging";

export type ChargeLimit = {
  adjustable: boolean;
  enabled: boolean;
  stopsAt: number | null;
  applied: number | null;
  elsewhere: boolean;
};

export type Keyboard = {
  id: string;
  level: number;
  max: number;
};

export type PowerDevice = {
  id: string;
  name: string | null;
  kind: PowerDeviceKind;
  level: number;
  charging: boolean;
};

export type PowerDeviceKind =
  "mouse" | "keyboard" | "headphones" | "speaker" | "gamepad" | "phone" | "tablet" | "pen" | "touchpad" | "other";

export type PowerState = {
  battery: Battery | null;
  devices: PowerDevice[];
  keyboard: Keyboard | null;
  profiles: Profiles | null;
};

export type Profiles = {
  active: string;
  available: string[];
  degraded: string[];
};
