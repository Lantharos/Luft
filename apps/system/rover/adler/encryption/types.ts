import { createEffect, onCleanup, type Accessor } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import type { Task } from "../connections/state.tsx";

export interface SecurityKey {
  credential: string;
  name: string;
  pin: boolean;
}

/** What opens something that’s encrypted. */
export interface Ways {
  password: boolean;
  sharedPassword: boolean;
  /** Whether it was encrypted to the key of whoever is signed in. */
  sharedKey: boolean;
  recovery: boolean;
  keys: SecurityKey[];
}

export type Unlocking =
  | { kind: "password"; password: string }
  | { kind: "key"; pin: string | null }
  | { kind: "recovery"; key: string }
  | { kind: "mine" };

/** Does something with what opens it. */
export type Unlocked = (unlocking: Unlocking, job: Task) => void;

interface Plugged {
  name: string;
  hasPin: boolean;
  verifiesByItself: boolean;
}

const plugged = feed<Plugged | null>("rover.key");

/** The security key plugged in now, looked for only while `wanted`. */
export function pluggedKey(wanted: Accessor<boolean>) {
  createEffect(() => {
    if (!wanted()) return;
    post("rover.watchKey", true);
    onCleanup(() => post("rover.watchKey", false));
  });
  return plugged;
}

export const cancelKey = () => post("rover.cancelKey", null);
