import { sound, type Direction } from "../../commands";
import { read } from "../../shared/settings";

export const loudest = () => (read("loudness.allow-volume-above-100-percent") ? 1.5 : 1);

/** The device in use for playing or recording. */
export function active(direction: Direction) {
  const now = sound();
  if (!now) return;
  const [devices, chosen] = direction === "input" ? [now.inputs, now.defaultInput] : [now.outputs, now.defaultOutput];
  return devices.find(({ name }) => name === chosen) ?? devices[0];
}
