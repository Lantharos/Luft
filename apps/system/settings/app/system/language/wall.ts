export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(zone: string) {
  let formatter = partsFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    partsFormatters.set(zone, formatter);
  }
  return formatter;
}

export function wallTime(zone: string, epoch: number): WallTime {
  const parts = Object.fromEntries(
    partsFormatter(zone)
      .formatToParts(epoch)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

const asUtc = ({ year, month, day, hour, minute, second }: WallTime) =>
  Date.UTC(year, month - 1, day, hour, minute, second);

export function offsetMinutes(zone: string, epoch: number) {
  const whole = epoch - (((epoch % 1000) + 1000) % 1000);
  return Math.round((asUtc(wallTime(zone, whole)) - whole) / 60000);
}

export function toEpoch(zone: string, time: WallTime) {
  const guess = asUtc(time);
  const first = guess - offsetMinutes(zone, guess) * 60000;
  return guess - offsetMinutes(zone, first) * 60000;
}

export function offsetLabel(minutes: number) {
  if (minutes === 0) return "UTC";
  const sign = minutes > 0 ? "+" : "-";
  const hours = Math.floor(Math.abs(minutes) / 60);
  const rest = Math.abs(minutes) % 60;
  return `UTC${sign}${hours}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`;
}

export const city = (zone: string) => zone.split("/").at(-1)!.replaceAll("_", " ");

export function dayPeriods(locale: string) {
  const format = new Intl.DateTimeFormat(locale, { hour: "numeric", hourCycle: "h12", timeZone: "UTC" });
  const period = (hour: number) =>
    format.formatToParts(Date.UTC(2023, 0, 1, hour)).find((part) => part.type === "dayPeriod")!.value;
  return { am: period(0), pm: period(12) };
}
