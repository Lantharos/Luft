import { t } from "@luft/i18n";
import type { Printer, PrintJob } from "#lib/bindings.js";

import { COLOR_MODES, SIDES, statusLabel } from "../../../../../adler/printers/details";
export { needsAttention, papers, paperName } from "../../../../../adler/printers/details";

export function status(printer: Printer) {
  return t(statusLabel(printer));
}

export function summary(printer: Printer) {
  const state = status(printer);
  return printer.location ? `${state} · ${printer.location}` : state;
}

export function sideOptions(printer: Printer) {
  return printer.sides
    .filter((side) => side in SIDES)
    .map((side) => ({ value: side, label: t(SIDES[side]) }));
}

export function colorOptions(printer: Printer) {
  return printer.colorModes
    .filter((mode) => mode in COLOR_MODES)
    .map((mode) => ({ value: mode, label: t(COLOR_MODES[mode]) }));
}

export function jobsFor(printer: string, jobs: PrintJob[]) {
  return jobs.filter((job) => job.printer === printer);
}

export function connection(printer: Printer) {
  if (
    printer.device.startsWith("usb://") ||
    printer.device.includes("//localhost")
  )
    return t("settings-printers-by-usb");
  if (printer.temporary) return t("settings-printers-found-nearby");
  return printer.device.startsWith("dnssd://") ||
    printer.device.startsWith("ipp")
    ? t("settings-printers-on-network")
    : "";
}

export function swatch(color: string) {
  const first = color.split("#")[1];
  return first ? `#${first}` : "var(--text-muted)";
}
