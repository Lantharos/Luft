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
  SCLK: "sclk",
  PRSC: "prsc",
};
const capsJobs: CapsLock[] = ["capslock", "shiftlock", "escape", "swapescape", "backspace", "ctrl", "none"];

const isAltGr = (key: string, { altgr }: Options) =>
  altGrOn[key] === altgr || (altgr === "alt" && (key === "LALT" || key === "RALT"));

export function jobOf(key: string, options: Options, usesAltGr: boolean): Job {
  if (composeOn[key] && composeOn[key] === options.compose) return "compose";
  if (usesAltGr && altGrOn[key] && isAltGr(key, options)) return "altgr";
  return key === "CAPS" ? options.caps : "own";
}

export const altGrPlaces: readonly AltGr[] = ["ralt", "lalt", "alt", "rctrl", "menu", "rwin", "caps"];

/** What else a key could do. The key that is AltGr only says where AltGr could go instead. */
export function jobsOf(key: string, usesAltGr: boolean): Job[] {
  return [
    ...(key === "CAPS" ? capsJobs : (["own"] as const)),
    ...(usesAltGr && altGrOn[key] ? (["altgr"] as const) : []),
    ...(composeOn[key] ? (["compose"] as const) : []),
  ];
}

export const canChange = (key: string) => !!altGrOn[key] || !!composeOn[key];

export function withJob(key: string, job: Job, options: Options): Options {
  const freed: Options = composeOn[key] === options.compose ? { ...options, compose: "none" } : options;
  if (job === "altgr") return { ...freed, altgr: altGrOn[key]! };
  if (job === "compose") return { ...freed, compose: composeOn[key]! };
  return job === "own" ? freed : { ...freed, caps: job };
}
