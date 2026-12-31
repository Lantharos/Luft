export type AvailablePrinter = {
  name: string;
  description: string;
  location: string;
};

export type PrintJob = {
  id: number;
  printer: string;
  name: string;
  owner: string;
  state: number;
  created: number;
  mine: boolean;
};

export type Printer = {
  name: string;
  description: string;
  location: string;
  model: string;
  device: string;
  state: number;
  reasons: string[];
  message: string;
  accepting: boolean;
  temporary: boolean;
  default: boolean;
  markers: [string, number, string][];
  media: string[];
  mediaDefault: string;
  sides: string[];
  sidesDefault: string;
  colorModes: string[];
  colorModeDefault: string;
};

export type PrinterDevice = {
  uri: string;
  link: PrinterLink;
  name: string;
  model: string;
  deviceId: string;
};

export type PrinterDriver = {
  name: string;
  description: string;
  suits: boolean;
};

export type PrinterLink = "usb" | "network";

export type PrintersState = {
  printers: Printer[];
  available: AvailablePrinter[];
  jobs: PrintJob[];
};
