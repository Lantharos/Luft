import { createSignal } from "@lantharos/adler";

export interface Sort {
  column: string;
  direction: "ascending" | "descending";
}

export interface Settings {
  interval: number;
  history: number;
  temperature: "celsius" | "fahrenheit";
  slides: boolean;
  networkBits: boolean;
  wholeProcessor: boolean;
  showVirtual: boolean;
  flat: boolean;
  columns: string[];
  sort: Sort;
}

const [settings, set] = createSignal<Settings>({
  interval: 1000,
  history: 60,
  temperature: "celsius",
  slides: true,
  networkBits: false,
  wholeProcessor: true,
  showVirtual: false,
  flat: false,
  columns: ["cpu", "memory", "read", "write", "gpu"],
  sort: { column: "cpu", direction: "descending" },
});

export { settings };
export const change = (patch: Partial<Settings>) => set((now) => ({ ...now, ...patch }));
