import { createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import * as system from "../commands.ts";
import type { Join, Security, WifiNetwork } from "../commands.ts";
import { networks } from "../commands.ts";
import { locate } from "./regional.ts";

/** Why a network wasn’t joined, and whether its password was wrong. */
export class Refused extends Error {
  constructor(readonly password: boolean) {
    super(t(password ? "setup-network-wrong-password" : "setup-network-failed"));
  }
}

interface Attempt {
  ssid: string;
  done: () => void;
  fail: (error: Error) => void;
}

const [attempt, start] = createSignal<Attempt | null>(null);
const [refused, refuse] = createSignal<{ ssid: string; error: Error } | null>(null);

export const wifi = createMemo(() => networks()?.wifi ?? null);
export const cable = createMemo(() => !!networks()?.wired.some(({ state }) => state === "connected"));
export const connected = createMemo(() => wifi()?.networks.find(({ state }) => state === "connected") ?? null);
export const online = createMemo(() => cable() || !!connected());
export const secured = (security: Security) => security !== "open" && security !== "owe";

/** Whether a network is being joined. */
export const connecting = ({ ssid, state }: WifiNetwork) => state === "connecting" || attempt()?.ssid === ssid;
/** What went wrong with a network last. */
export const problemWith = (ssid: string) => (refused()?.ssid === ssid ? refused()!.error.message : "");

/** Resolves once the computer is on the network. */
function connect(ssid: string, begin: () => Promise<void>) {
  refuse(null);
  return new Promise<void>((done, fail) => {
    start({ ssid, done, fail });
    begin().catch(() => fail(new Refused(false)));
  })
    .catch((error: Error) => {
      refuse({ ssid, error });
      throw error;
    })
    .finally(() => untrack(attempt)?.ssid === ssid && start(null));
}

export const join = (request: Omit<Join, "device">) =>
  connect(request.ssid, () => system.joinWifi({ device: untrack(wifi)!.device, ...request }));

export const activate = ({ ssid, saved }: WifiNetwork) =>
  connect(ssid, () => system.activateWifi(saved!, untrack(wifi)!.device));

export function follow() {
  system.onNetworkFailed(({ path, reason }) => {
    if (path === untrack(wifi)?.device) untrack(attempt)?.fail(new Refused(reason === "password"));
  });
  createEffect(() => {
    if (connected()?.ssid === attempt()?.ssid) attempt()?.done();
  });
  createEffect(() => {
    if (networks() && online()) void locate();
  });
}
