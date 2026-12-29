import { formats } from "@luft/porcelain";

const units = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte", "petabyte"].map(
  (unit) => new Intl.NumberFormat(formats, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 1 }),
);
export function bytes(value: number) {
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    unit++;
    value /= 1000;
  }
  return units[unit]!.format(value);
}
