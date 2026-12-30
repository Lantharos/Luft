import { createSignal, holds, onCleanup, onKey, type AdlerNode } from "@lantharos/adler";
import { fieldSubmits } from "../input/focus.ts";

interface Layer {
  close: () => void;
  node?: AdlerNode;
}

const primaries = new Map<AdlerNode, () => void>();
const layers: Layer[] = [];
const [count, setCount] = createSignal(0);

export const dialogOpen = () => count() > 0;

export function primaryAction(button: AdlerNode, press: () => void) {
  primaries.set(button, press);
  onCleanup(() => primaries.delete(button));
}

/** Escape closes and Enter confirms only the dialog on top. */
export function dialogLayer(close: () => void) {
  const layer: Layer = { close };
  layers.push(layer);
  setCount(layers.length);
  onCleanup(() => {
    layers.splice(layers.indexOf(layer), 1);
    setCount(layers.length);
  });
  onKey((key) => {
    if (layers.at(-1) !== layer || key.repeat) return;
    if (key.key === "Escape") layer.close();
    if ((key.key !== "Return" && key.key !== "KP_Enter") || fieldSubmits()) return;
    for (const [button, press] of primaries) if (holds(layer.node!, button.id)) return press();
  });
  return (node: AdlerNode) => (layer.node = node);
}
