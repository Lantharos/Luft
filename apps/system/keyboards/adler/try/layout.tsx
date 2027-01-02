import { onKeyRelease, type Key } from "@lantharos/adler";
import { t } from "@lantharos/kontur";
import { NAMES, types } from "../board/codes.ts";
import type { LayoutEditor } from "../layout/editor.ts";
import { jobOf } from "../layout/jobs.ts";
import { ask } from "../state/request.ts";
import { createField, TryField } from "./field.tsx";
import { createQueue } from "./queue.ts";

const SHORTCUT_KEYS = ["LCTL", "RCTL", "LWIN", "RWIN", "LALT"];
/** The keys that change what others type, which the layout has to hear about. */
const CHANGES = new Set([...SHORTCUT_KEYS, "RALT", "LFSH", "RTSH", "CAPS", "COMP", "SCLK", "PRSC"]);

/** Types with the layout as it is now, and lights up the keys it’s done with. */
export function TryLayout({ editor }: { editor: LayoutEditor }) {
  const field = createField();
  const queue = createQueue();
  let held = new Set<string>();

  const light = () => editor.press(new Set([...held].filter((name) => !SHORTCUT_KEYS.includes(name) || helps(name))));
  const helps = (name: string) => jobOf(name, editor.layout().options, editor.altGr()) !== "own";
  const send = (name: string, down: boolean) => ask<string>("typing", "key", { key: name, down });

  function press(key: Key): boolean {
    const name = NAMES.get(key.code);
    if (!name) return false;
    const shortcut = SHORTCUT_KEYS.some((each) => held.has(each) && !helps(each));
    if (CHANGES.has(name) || (types(name) && !shortcut)) {
      held.add(name);
      light();
      const typed = send(name, true);
      queue.add(async () => field.write(await typed));
      return true;
    }
    if (!queue.busy() || shortcut) return false;
    queue.add(() => field.perform(key));
    return true;
  }
  onKeyRelease(({ code }) => {
    const name = NAMES.get(code);
    if (!name || !held.delete(name)) return;
    light();
    queue.add(async () => void (await send(name, false)));
  });
  function reset() {
    held = new Set();
    light();
    editor.reload();
  }
  return <TryField field={field} label={t("keyboards-try-layout-placeholder")} rows={2} fills onKey={press} onFocus={reset} />;
}
