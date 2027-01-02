import { localized, t } from "@lantharos/kontur";
import type { Entry, Place } from "../commands.ts";

/** The address of a file by its path. */
export const uri = (path: string) => "file://" + path.split("/").map(encodeURIComponent).join("/");

/** The path of a file on this computer, or nothing for what is elsewhere. */
export function path(entry: Pick<Entry, "uri">) {
  if (!entry.uri.startsWith("file:///")) return "";
  try {
    return decodeURIComponent(entry.uri.slice(7));
  } catch {
    return "";
  }
}

/** The folder something is in. */
export function parentOf(uri: string) {
  const folder = uri.slice(0, uri.lastIndexOf("/"));
  return folder.endsWith("/") ? folder + "/" : folder;
}

/** Whether something is a file or folder of its own, and not somewhere that gathers others, like the trash. */
export const isPlace = (uri: string | undefined) => !!uri && !/^(trash|recent|network):/.test(uri);

export function label(place: Place) {
  if (place.icon === "user-trash") return t("rover-place-trash");
  if (place.uri === "recent:///") return t("rover-place-recent");
  if (place.icon === "user-home") return t("rover-place-home");
  if (place.icon === "drive-harddisk") return t("rover-place-computer");
  return place.name;
}

const clock = localized((formats) => new Intl.DateTimeFormat(formats, { timeStyle: "short" }));
const weekday = localized(
  (formats) => new Intl.DateTimeFormat(formats, { weekday: "long", hour: "numeric", minute: "numeric" }),
);
const day = localized((formats) => new Intl.DateTimeFormat(formats, { month: "short", day: "numeric" }));
const date = localized((formats) => new Intl.DateTimeFormat(formats, { dateStyle: "medium" }));

/** A moment as precisely as it still matters: the time today, the date once it’s older. */
export function when(seconds: number) {
  const then = new Date(seconds * 1000);
  const now = new Date();
  const midnight = (moment: Date) => new Date(moment).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(then)) / 86_400_000);
  if (days <= 0) return clock().format(then);
  if (days === 1) return t("ui-time-yesterday", { time: clock().format(then) });
  if (days < 7) return weekday().format(then);
  return (then.getFullYear() === now.getFullYear() ? day : date)().format(then);
}

export function kind(entry: Entry) {
  return entry.directory ? t("rover-kind-folder") : entry.kind;
}
