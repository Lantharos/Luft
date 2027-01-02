import { batch, createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import * as system from "../commands.ts";
import type { Drive, MovingBox, Survey, Target, WindowsChoices, WindowsVolume } from "../commands.ts";
import { computer, installer } from "../commands.ts";
import { goTo, next, phase, skip, step } from "./flow.ts";
import { joining } from "./organization.ts";
import { keyboard, language, suggestFrom, zone } from "./regional.ts";

const { portable, nvidia, encryption } = untrack(computer);

const [survey, found] = createSignal<Survey | null>(null);
const [surveyProblem, blame] = createSignal("");
const [surveying, look] = createSignal(false);
const [box, unpack] = createSignal<MovingBox | null>(null);
export { box, survey, surveying, surveyProblem };

export const [forSomeoneElse, setForSomeoneElse] = createSignal(false);
export const [windowsChoices, setWindowsChoices] = createSignal<WindowsChoices>({
  fastStartupOff: true,
  universalClock: true,
  bluetooth: true,
});
export const [hostname, setHostname] = createSignal("");

const stage = createMemo(() => installer()?.stage ?? "idle");
export const failed = createMemo(() => stage() === "failed");
export const finished = createMemo(() => stage() === "finished");
export const installing = createMemo(() => stage() !== "idle" && !failed() && !finished());
export const progress = createMemo(() => installer()?.progress ?? 0);

/** Whether a recovery key has to be made, by this computer’s own rules or those of the organization it joins. */
export const recoveryRequired = createMemo(() =>
  [encryption, joining()?.policy.encryption].some(
    (rules) => rules?.["trusted-startup-required"] || rules?.["recovery-key-required"],
  ),
);

/** Looks at every drive, and at what the systems on them are set to. */
export async function lookAtDrives() {
  look(true);
  blame("");
  try {
    const drives = await system.survey();
    found(drives);
    suggestFrom(drives.hints);
  } catch (error) {
    blame((error as Error).message);
  }
  look(false);
}

export const openMovingBox = (code: string) => system.openMovingBox(code).then(unpack);

/** A name for a computer, after who uses it. */
export function suggestHostname(name: string) {
  const owner = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${owner || "luft"}-${portable ? "laptop" : "computer"}`;
}

const regional = () =>
  untrack(() => ({
    locale: language().locale,
    keyboard: keyboard(),
    timezone: zone(),
    hostname: hostname() || suggestHostname(""),
  }));

/** Every Windows that stays on the computer and can be changed, on any drive. */
export function windowsStaying({ kind, drive }: Target): WindowsVolume[] {
  const stays = ({ block, blocked }: Drive) => blocked !== "read-only" && !(kind === "whole" && block === drive);
  return (survey()?.drives ?? [])
    .filter(stays)
    .flatMap(({ windows }) => (windows && (!windows.blocked || windows.blocked === "full") ? [windows] : []));
}

export async function install(target: Target) {
  const elsewhere = untrack(() => forSomeoneElse() && !recoveryRequired());
  await system.configure(regional());
  await system.install({
    target,
    variant: nvidia ? "nvidia" : "default",
    windows: untrack(windowsChoices),
    forSomeoneElse: elsewhere,
    organization: untrack(joining)?.text ?? null,
  });
  batch(() => {
    skip("account", elsewhere);
    next();
  });
}

/** Keeps whoever waits busy until the computer goes down. */
const restarting = new Promise<never>(() => {});

/** Creates the account, and on a computer that waited for its owner makes it theirs, which restarts it. */
export async function createAccount(account: system.Account, computerName: string) {
  setHostname(computerName);
  if (phase === "unclaimed") {
    await system.claim(regional(), account);
    return restarting;
  }
  await system.configure(regional());
  await system.createAccount(account);
  next();
}

export function tryAgain() {
  void lookAtDrives();
  goTo("destination");
}

/** Keeps the system being installed in step with what’s chosen, and turns to what went wrong. */
export function follow() {
  createEffect(() => {
    void [language(), keyboard(), zone()];
    if (untrack(installing)) void system.configure(regional());
  });
  createEffect(() => {
    if (failed() && untrack(step) === "account") goTo("finishing");
  });
}
