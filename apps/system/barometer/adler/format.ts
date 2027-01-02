import { formats, localized, t } from "@lantharos/kontur";
import { settings } from "./monitor/settings.ts";

const NONE = "–";
const MEMORY = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"];
const BITS = ["bit", "kilobit", "megabit", "gigabit"];
const made = localized(() => new Map<string, Intl.NumberFormat>());

function format(value: number, digits: number, options: Intl.NumberFormatOptions = {}) {
  const key = `${digits}${options.style}${options.unit}`;
  let formatter = made().get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(formats(), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      ...options,
    });
    made().set(key, formatter);
  }
  return formatter.format(value);
}

function scaled(value: number, base: number, units: string[], every = "") {
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= base;
    unit++;
  }
  return format(value, value >= 100 || !unit ? 0 : 1, { style: "unit", unit: units[unit] + every });
}

export const count = (value: number) => format(Math.round(value), 0);
export const decimal = (value: number, digits: number) => format(value, digits);
export const memory = (value: number) => scaled(value, 1024, MEMORY);
export const size = (value: number) => scaled(value, 1000, MEMORY);
export const rate = (value: number) => scaled(value, 1000, MEMORY, "-per-second");
export const networkRate = (value: number) =>
  settings().networkBits ? scaled(value * 8, 1000, BITS, "-per-second") : rate(value);
export const linkSpeed = (megabits: number) => scaled(megabits * 1e6, 1000, BITS, "-per-second");

export const percent = (value: number | null | undefined, digits = 0) =>
  value == null ? NONE : format(Math.max(0, value) / 100, digits, { style: "percent" });

export const share = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);

export function temperature(celsius: number | null | undefined) {
  if (celsius == null) return NONE;
  return settings().temperature === "fahrenheit" ? `${count((celsius * 9) / 5 + 32)} °F` : `${count(celsius)} °C`;
}

export function frequency(megahertz: number | null | undefined) {
  if (!megahertz) return NONE;
  return megahertz >= 1000 ? `${format(megahertz / 1000, 2)} GHz` : `${count(megahertz)} MHz`;
}

export const watts = (value: number) => t("ui-power-watts", { watts: format(value, value < 10 ? 1 : 0) });
export const wattHours = (value: number) => `${format(value, 1)} Wh`;

/** How long the processor worked on something, from its seconds. */
export function processorTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = (seconds % 60).toFixed(hours ? 0 : 1).padStart(hours ? 2 : 4, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}
