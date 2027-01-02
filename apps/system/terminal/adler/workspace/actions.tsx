import { pasteText, quit } from "@lantharos/adler";
import { openDialog } from "@lantharos/kontur";
import { CloseDialog, PasteDialog } from "../dialogs.tsx";
import { request, status } from "../sessions.ts";
import { dangers } from "./paste.ts";
import { panesOf } from "./layout.ts";
import { close, everyPane, type Tab } from "./workspace.ts";

const ask = (programs: string[], confirm: () => void) =>
  void openDialog((onClose) => <CloseDialog programs={programs} onClose={onClose} onConfirm={confirm} />);

export const closePane = (id: number) => close([id], ask);
export const closeTab = (tab: Tab) => close(panesOf(tab.layout()), ask);

export function closeWindow() {
  const all = everyPane();
  if (all.length) close(all, ask);
  else quit();
}

/** Pastes text, after a look at it when it could do harm. */
export function paste(id: number, text: string) {
  if (!text) return;
  const run = () => request(id, "paste", { text });
  const found = dangers(text, status(id, "bracketed")() ?? false);
  if (found.length)
    openDialog((onClose) => <PasteDialog text={text} dangers={found} onClose={onClose} onPaste={run} />);
  else run();
}

export const pasteInto = (id: number) => pasteText((text) => paste(id, text));
