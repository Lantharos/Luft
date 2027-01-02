import { pasteText, quit } from "@lantharos/adler";
import { openDialog } from "@lantharos/kontur";
import { CloseDialog, PasteDialog } from "../dialogs.tsx";
import { paste, programsIn } from "../commands.ts";
import { status } from "../sessions.ts";
import { dangers } from "./paste.ts";
import { panesOf } from "./layout.ts";
import { close, everyPane, type Tab } from "./workspace.ts";

/** Closes terminals, after asking when programs still run in them. */
async function closeAll(ids: number[]) {
  const programs = await programsIn(ids);
  if (programs.length)
    openDialog((onClose) => <CloseDialog programs={programs} onClose={onClose} onConfirm={() => close(ids)} />);
  else close(ids);
}

export const closePane = (id: number) => void closeAll([id]);
export const closeTab = (tab: Tab) => void closeAll(panesOf(tab.layout()));

export function closeWindow() {
  const all = everyPane();
  if (all.length) void closeAll(all);
  else quit();
}

/** Pastes text, after a look at it when it could do harm. */
export function pasteSafely(id: number, text: string) {
  if (!text) return;
  const run = () => void paste(id, text);
  const found = dangers(text, status(id, "bracketed")() ?? false);
  if (found.length)
    openDialog((onClose) => <PasteDialog text={text} dangers={found} onClose={onClose} onPaste={run} />);
  else run();
}

export const pasteInto = (id: number) => pasteText((text) => pasteSafely(id, text));
