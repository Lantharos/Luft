import type { AltGr, CapsLock, ComposeKey, Options } from "../types.ts";

/** What a key that types nothing can be made to do. */
export type Job = "own" | "altgr" | "compose" | CapsLock;

const altGrOn: Record<string, AltGr> = {
  RALT: "ralt",
  LALT: "lalt",
  RCTL: "rctrl",
  COMP: "menu",
  RWIN: "rwin",
  CAPS: "caps",
};
const composeOn: Record<string, ComposeKey> = {
  RALT: "ralt",
  RCTL: "rctrl",
  COMP: "menu",
  RWIN: "rwin",
  CAPS: "caps",
};
const capsJobs: CapsLock[] = ["capslock", "shiftlock", "escape", "swapescape", "backspace", "ctrl", "none"];

export const altGrPlaces: readonly AltGr[] = ["ralt", "lalt", "alt", "rctrl", "menu", "rwin", "caps"];
export const composePlaces: readonly ComposeKey[] = ["none", "ralt", "rctrl", "menu", "rwin", "caps", "sclk", "prsc"];

const keyFor = (on: Record<string, string>, place: string) => Object.keys(on).find((key) => on[key] === place);
/** The key that’s AltGr, or the right one when both Alt keys are. */
export const altGrKey = ({ altgr }: Options) => (altgr === "alt" ? "RALT" : keyFor(altGrOn, altgr));
export const composeKey = ({ compose }: Options) => keyFor(composeOn, compose);

const isAltGr = (key: string, { altgr }: Options) =>
  altGrOn[key] === altgr || (altgr === "alt" && (key === "LALT" || key === "RALT"));

export function jobOf(key: string, options: Options, usesAltGr: boolean): Job {
  if (composeOn[key] && composeOn[key] === options.compose) return "compose";
  if (usesAltGr && altGrOn[key] && isAltGr(key, options)) return "altgr";
  return key === "CAPS" ? options.caps : "own";
}

/** What else a key could do. */
export function jobsOf(key: string, usesAltGr: boolean): Job[] {
  return [
    ...(key === "CAPS" ? capsJobs : (["own"] as const)),
    ...(usesAltGr && altGrOn[key] ? (["altgr"] as const) : []),
    ...(composeOn[key] ? (["compose"] as const) : []),
  ];
}

export const canChange = (key: string) => key in altGrOn;

export function withJob(key: string, job: Job, options: Options): Options {
  const freed: Options = composeOn[key] === options.compose ? { ...options, compose: "none" } : options;
  if (job === "altgr") return { ...freed, altgr: altGrOn[key]! };
  if (job === "compose") return { ...freed, compose: composeOn[key]! };
  return job === "own" ? freed : { ...freed, caps: job };
}
