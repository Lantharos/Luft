import { feed, post } from "@lantharos/adler/shell";
import { read } from "../../shared/controls";
import type { SoundSnapshot } from "./types";

export type Target = "input" | "output";

export const sound = feed<SoundSnapshot | null>("settings.audio");
export const audio = (action: string, params: object) => post("settings.audio", { action, ...params });

export const loudest = () => (read("loudness.allow-volume-above-100-percent") ? 1.5 : 1);

/** The device in use for playing or recording. */
export function active(target: Target) {
  const data = sound();
  if (!data) return;
  const devices = target === "input" ? data.inputs : data.outputs;
  return devices.find(({ name }) => name === (target === "input" ? data.defaultInput : data.defaultOutput)) ?? devices[0];
}
