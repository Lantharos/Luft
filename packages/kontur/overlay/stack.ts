import { createSignal, holds, onCleanup, onKey, type AdlerNode, type Key } from "@lantharos/adler";
import { fieldSubmits } from "../input/focus.ts";

interface Layer {
  close: () => void;
  node?: AdlerNode;
}

const primaries = new Map<AdlerNode, () => void>();
const layers: Layer[] = [];
const [count, setCount] = createSignal(0);

export const dialogOpen = () => count() > 0;

/** Whether nothing is open over this, which for what’s in a dialog means its own is on top. */
export function onTop(node: AdlerNode) {
  const top = layers.at(-1);
  return !top || holds(top.node!, node.id);
}

export function primaryAction(button: AdlerNode, press: () => void) {
  primaries.set(button, press);
  onCleanup(() => primaries.delete(button));
}

const confirms = (key: Key) => (key.key === "Return" || key.key === "KP_Enter") && !key.repeat && !fieldSubmits();

function confirm(node: AdlerNode) {
  for (const [button, press] of primaries) if (holds(node, button.id)) return press();
}

/** Lets Enter press the primary button of a window that asks one thing, such as an installer. */
export function confirmsWithEnter(node: AdlerNode) {
  onKey((key) => {
    if (!count() && confirms(key)) confirm(node);
  });
  return node;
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
    if (confirms(key)) confirm(layer.node!);
  });
  return (node: AdlerNode) => (layer.node = node);
}
