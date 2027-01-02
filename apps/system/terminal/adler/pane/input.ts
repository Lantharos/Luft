import {
  createEffect,
  createSignal,
  cursor,
  onCleanup,
  onKeyRelease,
  onModifiers,
  type Key,
  type PointerInput,
} from "@lantharos/adler";
import { showMessage, t } from "@lantharos/kontur";
import { followLink, point, press, turnWheel } from "../commands.ts";
import { status } from "../sessions.ts";
import { shortcut } from "../workspace/shortcuts.ts";

/** Keys that change what others do, and nothing on their own. */
const MODIFIERS =
  /^(Shift|Control|Alt|Super|Meta|Hyper|ISO_Level\d_Shift|ISO_Next_Group|Caps_Lock|Num_Lock|Mode_switch)/;

const [held, hold] = createSignal({ shift: false, ctrl: false, alt: false, logo: false });

export function followModifiers() {
  onModifiers(hold);
}

export function pressKey(id: number, key: Key) {
  if (shortcut(key)) return;
  const { code, text, base, pressed, repeat, shift, ctrl, alt, logo } = key;
  void press(id, { code, text, base, pressed, repeat, shift, ctrl, alt, logo });
}

export const changesOthers = (key: Key) => MODIFIERS.test(key.key);

export function sendReleases(id: number) {
  onKeyRelease((key) => pressKey(id, key));
}

async function openLink(address: string) {
  const refusal = await followLink(address);
  if (refusal) showMessage(t(`terminal-desktop-link-${refusal}`), "");
}

interface Mouse {
  id: number;
  /** Where the text starts in the pane. */
  origin: [x: number, y: number];
  openMenu: (x: number, y: number) => void;
  focus: () => void;
}

/** Hands the mouse to the terminal, apart from what its window does with it. */
export function mouse({ id, origin: [left, top], openMenu, focus }: Mouse) {
  const takes = status(id, "takesMouse");
  const link = status(id, "link");
  const [over, enter] = createSignal(false);
  let last = { x: 0, y: 0 };
  let ctrl = false;

  const send = (action: PointerInput["action"], button?: PointerInput["button"]) =>
    void point(id, { action, button: button ?? null, ...last, ...held() });

  createEffect(() => {
    if (!over()) return;
    if (held().ctrl !== ctrl) {
      ctrl = held().ctrl;
      send("move");
    }
  });
  createEffect(() => {
    if (!over()) return;
    cursor(link() ? "pointer" : takes() && !held().shift ? "default" : "text");
    onCleanup(() => cursor("default"));
  });

  return {
    onHover: enter,
    onPointer({ action, button, x, y }: PointerInput) {
      last = { x: x - left, y: y - top };
      if (action === "press") focus();
      const forwarded = takes() && !held().shift;
      if (button === "right" && !forwarded) {
        if (action === "press") openMenu(x, y);
        return;
      }
      const address = link();
      if (address && button === "left" && held().ctrl) {
        if (action === "press") void openLink(address);
        return;
      }
      send(action, button);
    },
    scroll(rows: number, notches: number) {
      const turned = takes() && !held().shift && notches ? notches : rows;
      void turnWheel(id, turned, { action: "move", button: null, ...last, ...held() });
    },
  };
}
