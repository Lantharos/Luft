export type Defaults = {
  interface: string;
  monospace: string;
};

export type FontFamily = {
  name: string;
  styles: number;
  monospace: boolean;
  file: string;
  removable: boolean;
};

export type Role = "interface" | "monospace";
