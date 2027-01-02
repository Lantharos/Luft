import type { PlainMessageId } from "@lantharos/kontur";
import type { Printer } from "../../commands";

const PROCESSING = 4;
const STOPPED = 5;

const PROBLEMS: [prefix: string, label: PlainMessageId, serious: boolean][] = [
  ["media-empty", "settings-printers-status-no-paper", true],
  ["media-jam", "settings-printers-status-jam", true],
  ["marker-supply-empty", "settings-printers-status-no-ink", true],
  ["toner-empty", "settings-printers-status-no-toner", true],
  ["cover-open", "settings-printers-status-cover-open", true],
  ["door-open", "settings-printers-status-cover-open", true],
  ["offline", "settings-printers-status-offline", true],
  ["connecting-to-device", "settings-printers-status-offline", true],
  ["cups-missing-filter", "settings-printers-status-cant-print", true],
  ["media-low", "settings-printers-status-low-paper", false],
  ["marker-supply-low", "settings-printers-status-low-ink", false],
  ["toner-low", "settings-printers-status-low-toner", false],
];

export const SIDES: Record<string, PlainMessageId> = {
  "one-sided": "settings-printers-sides-off",
  "two-sided-long-edge": "settings-printers-sides-long",
  "two-sided-short-edge": "settings-printers-sides-short",
};

export const COLOR_MODES: Record<string, PlainMessageId> = {
  color: "settings-printers-color-color",
  monochrome: "settings-printers-color-gray",
};

const ISO = /^[abc]\d+$/;

function found(printer: Printer) {
  return PROBLEMS.find(([prefix]) => printer.reasons.some((reason) => reason.startsWith(prefix)));
}

export function needsAttention(printer: Printer) {
  return found(printer)?.[2] ?? false;
}

export function statusLabel(printer: Printer): PlainMessageId {
  const trouble = found(printer);
  if (trouble) return trouble[1];
  if (!printer.accepting || printer.state === STOPPED) return "settings-printers-status-paused";
  if (printer.state === PROCESSING) return "settings-printers-status-printing";
  return "settings-printers-status-ready";
}

export function paperName(keyword: string) {
  const [, size = keyword] = keyword.split("_");
  if (ISO.test(size)) return size.toUpperCase();
  return size
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function papers(printer: Printer) {
  const seen = new Set<string>();
  return printer.media
    .map((keyword) => ({ value: keyword, label: paperName(keyword) }))
    .filter((paper) => !seen.has(paper.label) && Boolean(seen.add(paper.label)));
}
