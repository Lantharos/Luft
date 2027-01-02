import { feed } from "@lantharos/adler/shell";

interface Computer {
  screenReader: boolean;
  user: string;
  login: string;
  name: string;
  os: string;
  args: string[];
  /** Nothing outside the app may change. */
  preview: boolean;
}

interface Hardware {
  bluetooth: boolean;
  battery: boolean;
  wifi: boolean;
  mouse: boolean;
  touchpad: boolean;
  copilotKey: boolean;
  pen: boolean;
}

export const hardware = feed<Hardware>("settings.hardware");
export const computer = () => feed<Computer>("settings.system")()!;
