import type { Key } from "@lantharos/adler";
import { TypeSelect } from "../../src/lib/file-manager/view/type-select.ts";

export function typeSelect(
  entries: () => readonly { name: string }[],
  current: () => number,
  move: (index: number) => void,
) {
  const typed = new TypeSelect(Date.now);
  return (key: Key) => {
    if (key.alt || key.ctrl || key.logo || !key.text || /[\x00-\x1f\x7f]/.test(key.text)) return false;
    if (key.key === "space" && !typed.active) return false;
    const index = typed.find(key.text, entries(), current());
    if (index !== -1) move(index);
    return true;
  };
}
