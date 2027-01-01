import { onKey, untrack, type Key } from "@lantharos/adler";
import { dialogOpen, t, textFocused } from "@luft/kontur";
import { Board } from "../board/board.tsx";
import { NAMES, types } from "../board/codes.ts";
import { beyond, caps, type Cap } from "../board/geometry.ts";
import { after, ALTGR, SHIFT } from "../board/levels.ts";
import { openCharacters } from "../dialogs/characters.tsx";
import { complain } from "../state/notice.ts";
import { ask } from "../state/request.ts";
import { TryLayout } from "../try/layout.tsx";
import { EMPTY, type Levels, type Sign } from "../types.ts";
import { Accents } from "./accents.tsx";
import type { LayoutEditor } from "./editor.ts";
import { altGrPlaces, canChange, jobOf, jobsOf, type Job } from "./jobs.ts";
import { JobPanel, jobPanelWidth, KeyPanel, keyPanelWidth, slotsOf } from "./panel.tsx";
import { signOf } from "./table.ts";

const ARROWS = new Set(["Left", "Right", "Up", "Down"]);
const SHIFTS = ["LFSH", "RTSH"];
const isShift = (key: string) => SHIFTS.includes(key);
const jobLabels: Partial<Record<Job, string>> = { swapescape: "escape", none: "nothing" };

/** Latches Shift and AltGr, picks keys, and puts what’s typed on the one that’s open. */
function createControls(editor: LayoutEditor) {
  const { selected, select, level, setLevel, latched, latch, openDead, placing } = editor;
  const job = (key: string) => jobOf(key, editor.layout().options, editor.altGr());
  const isAltGr = (key: string) => job(key) === "altgr";
  const layer = () => (latched().has("shift") ? SHIFT : 0) + (latched().has("altgr") ? ALTGR : 0);

  function pick(name: string | null) {
    const open = name !== null && types(name) ? slotsOf(editor, name) : [0];
    if (!open.length) return select(null);
    const wanted = latched().size ? layer() : level();
    select(name, open.includes(wanted) ? wanted : open[0]);
  }

  function set(name: string, at: number, sign: Sign) {
    const dead = untrack(openDead);
    if (!dead) return editor.assign(name, at, sign);
    const base = editor.levels(name)[at]!.text;
    const next = sign.kind === "dead" && editor.own(sign.keysym) ? sign.keysym : undefined;
    const result = next ? { text: "", next } : sign.kind === "character" ? { text: sign.text } : null;
    void editor.setResult(dead.keysym, base, result).catch(complain);
  }

  /** Puts the dead key that’s looking for a place here, or asks what to put here. */
  function press(name: string, at: number) {
    setLevel(at);
    const moving = placing();
    if (!moving) return openCharacters(editor, (sign) => set(name, at, sign));
    const dead = editor.own(moving);
    editor.assign(name, at, dead ? signOf(dead) : { keysym: moving, text: editor.deadKeys().find(({ keysym }) => keysym === moving)!.symbol, kind: "dead" });
    editor.place(null);
  }

  function toggle(what: string, on = !latched().has(what)) {
    const next = new Set(latched());
    if (on) next.add(what);
    else next.delete(what);
    latch(next);
  }

  function onPress({ name, label }: Cap) {
    const choose = () => pick(selected() === name ? null : name);
    if (!label) return choose;
    if (isShift(name)) return () => toggle("shift");
    if (!canChange(name)) return undefined;
    return () => {
      if (isAltGr(name)) toggle("altgr", selected() !== name);
      choose();
    };
  }

  function typed(name: string, text: string) {
    const at = level();
    ask<Sign>("layouts", "describe", { text }).then((sign) => set(name, at, sign), complain);
  }

  function keys(key: Key): boolean {
    if (dialogOpen() || textFocused() || key.ctrl || key.logo) return false;
    const name = selected();
    if (key.key === "Escape") {
      if (name) select(null);
      else if (placing()) editor.place(null);
      else if (openDead()) editor.showDead(null);
      else if (latched().size) latch(new Set<string>());
      else return false;
      return true;
    }
    if (!name) {
      const pressed = NAMES.get(key.code);
      if (!pressed || !types(pressed) || key.alt) return false;
      if (!caps(editor.shape()).some((cap) => cap.name === pressed)) return false;
      pick(pressed);
      return true;
    }
    if (ARROWS.has(key.key)) {
      const next = beyond(editor.shape(), name, key.key);
      if (next) pick(next);
      return true;
    }
    if (!types(name)) return false;
    if (key.key === "Tab" || key.key === "ISO_Left_Tab") {
      const open = slotsOf(editor, name);
      const by = key.shift || key.key === "ISO_Left_Tab" ? -1 : 1;
      setLevel(open[(open.indexOf(level()) + by + open.length) % open.length]!);
    } else if (key.key === "Return" || key.key === "KP_Enter") press(name, level());
    else if (key.key === "BackSpace" || key.key === "Delete") set(name, level(), EMPTY);
    else if (key.text && [...key.text].length === 1 && !/[\x00-\x20\x7f]/.test(key.text)) typed(name, key.text);
    else return false;
    return true;
  }

  return { job, isAltGr, layer, onPress, press, keys };
}

export function LayoutPage({ editor }: { editor: LayoutEditor }) {
  const { deadKey, openDead, latched, levels, selected } = editor;
  const { job, isAltGr, layer, onPress, press, keys } = createControls(editor);
  onKey(keys);

  function label(cap: Cap) {
    const does = job(cap.name);
    if (does === "own" || does === "capslock")
      return /^[a-z]/.test(cap.label!) ? t("keyboards-key-" + cap.label) : cap.label!;
    return t("keyboards-job-" + (jobLabels[does] ?? does));
  }
  /** Lights up the keys that are held, and the one that types the open dead key. */
  const pressed = (key: string) =>
    editor.pressed().has(key) ||
    (isShift(key) && latched().has("shift")) ||
    (latched().has("altgr") && isAltGr(key)) ||
    (!!deadKey() && levels(key).some(({ keysym }) => keysym === deadKey()));
  const shown = (key: string): Levels => {
    const dead = openDead();
    return dead ? after(levels(key), new Map(dead.pairs.map((pair) => [pair.base, pair])), editor.layout().dead) : levels(key);
  };

  return (
    <view class="grow flex-col gap-4">
      <view class="absolute inset-0" focusable={false} onClick={() => editor.select(null)} />
      <Accents editor={editor} />
      <Board
        geometry={editor.shape}
        levels={shown}
        underneath={(key) => (openDead() ? levels(key) : null)}
        layer={() => (latched().size || openDead() ? layer() : null)}
        label={label}
        selected={selected}
        pressed={pressed}
        onPress={onPress}
        onKey={keys}
        panel={(name) =>
          types(name)
            ? {
                width: keyPanelWidth(slotsOf(editor, name).length),
                content: <KeyPanel editor={editor} name={name} press={(at) => press(name, at)} />,
              }
            : { width: jobPanelWidth(isAltGr(name) ? altGrPlaces : jobsOf(name, editor.altGr())), content: <JobPanel editor={editor} name={name} /> }
        }
      />
      <TryLayout editor={editor} />
    </view>
  );
}
