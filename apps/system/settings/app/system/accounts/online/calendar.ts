import type { PlainMessageId } from "@lantharos/kontur";
import type { CalendarInfo, CalendarProblem } from "../../../commands";

export const NAMED = [
  { color: "#4f7cff", name: "settings-calendars-color-blue" },
  { color: "#12a594", name: "settings-calendars-color-teal" },
  { color: "#30a46c", name: "settings-calendars-color-green" },
  { color: "#f5a524", name: "settings-calendars-color-amber" },
  { color: "#e5484d", name: "settings-calendars-color-red" },
  { color: "#e93d82", name: "settings-calendars-color-pink" },
  { color: "#8e4ec6", name: "settings-calendars-color-purple" },
  { color: "#978365", name: "settings-calendars-color-brown" },
] as const;

export const PROBLEMS = {
  offline: "settings-calendars-problem-offline",
  unavailable: "settings-calendars-problem-unavailable",
  signIn: "settings-calendars-problem-sign-in",
  refused: "settings-calendars-problem-refused",
  gone: "settings-calendars-problem-gone",
  notCalendar: "settings-calendars-problem-not-calendar",
  unprotected: "settings-calendars-problem-unprotected",
  unreadable: "settings-calendars-problem-unreadable",
  failed: "settings-calendars-problem-failed",
} as const satisfies Record<CalendarProblem, PlainMessageId>;

export const unusedColor = (calendars: CalendarInfo[]) =>
  (NAMED.find(({ color }) => calendars.every((calendar) => calendar.color !== color)) ?? NAMED[0]).color;

const PERSONAL = "local";

export const deletable = ({ id, source }: CalendarInfo) => source.kind === "local" && id !== PERSONAL;
