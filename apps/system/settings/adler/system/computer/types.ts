export type About = {
  deviceName: string;
  hostname: string;
  system: string;
  kernel: string;
  version: string | null;
  built: number | null;
  processor: string | null;
  graphics: string[];
  memory: number | null;
  storage: Storage | null;
};

export type OtherSystem = {
  id: string;
  kind: SystemKind;
  name: string;
  size: number;
};

export type Storage = {
  total: number;
  free: number;
  manageable: boolean;
};

export type SystemKind = "windows" | "linux";
