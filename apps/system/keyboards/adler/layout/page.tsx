import { onKey } from "@lantharos/adler";
import { dialogOpen, t } from "@luft/kontur";
import { Board } from "../board/board.tsx";
import { guessGeometry, type Cap } from "../board/geometry.ts";
import { after, ALTGR, SHIFT } from "../board/levels.ts";
import { altGr, deadKey, held, hold, layout, levelsOf, openDead, select, selected } from "../state.ts";
import { Try } from "../try.tsx";
import type { Levels } from "../types.ts";
import { DeadKeys } from "./dead.tsx";
import { canChange, jobOf, type Job } from "./jobs.ts";
import { JobPanel, KeyPanel, panelWidth } from "./panel.tsx";

const SHIFTS = ["LFSH", "RTSH"];
const isShift = (key: string) => SHIFTS.includes(key);
const jobLabels: Partial<Record<Job, string>> = { swapescape: "escape", none: "nothing" };

const ownName = (cap: Cap) => (/^[a-z]/.test(cap.label ?? "") ? t("keyboards-key-" + cap.label) : (cap.label ?? ""));

function labelOf(cap: Cap) {
  const job = jobOf(cap.name, layout().options, altGr());
  if (job === "own" || job === "capslock") return cap.name === "ESC" && layout().options.caps === "swapescape" ? t("keyboards-key-caps-lock") : ownName(cap);
  return t("keyboards-job-" + (jobLabels[job] ?? job));
}

const isAltGr = (key: string) => jobOf(key, layout().options, altGr()) === "altgr";
const doing = (key: string) => (isShift(key) ? "shift" : isAltGr(key) ? "altgr" : null);
/** Lights up the keys that are held, and the one that types the open dead key. */
const pressed = (key: string) => {
  const what = doing(key);
  return (!!what && held().has(what)) || (!!deadKey() && levelsOf(key).some(({ keysym }) => keysym === deadKey()));
};

function toggle(what: string) {
  const next = new Set(held());
  if (!next.delete(what)) next.add(what);
  hold(next);
}

/** The level on the keys, or null for all of them at once. */
const layer = () =>
  held().size || openDead() ? (held().has("shift") ? SHIFT : 0) + (held().has("altgr") ? ALTGR : 0) : null;

function shown(key: string): Levels {
  const dead = openDead();
  return dead ? after(levelsOf(key), new Map(dead.pairs.map((pair) => [pair.base, pair])), layout().dead) : levelsOf(key);
}

function press(cap: Cap) {
  const { name } = cap;
  const pick = () => select(selected() === name ? null : name);
  if (!cap.label) return pick;
  if (isShift(name)) return () => toggle("shift");
  if (!canChange(name)) return undefined;
  return () => {
    if (isAltGr(name) && selected() !== name) hold(new Set([...held(), "altgr"]));
    else if (isAltGr(name)) hold(new Set([...held()].filter((each) => each !== "altgr")));
    pick();
  };
}

function panel(name: string) {
  const types = name === "SPCE" || /^(TLDE|BKSL|LSGT|A[A-E]\d\d)$/.test(name);
  return types ? { width: panelWidth(name), content: <KeyPanel name={name} /> } : { width: 452, content: <JobPanel name={name} own={t("keyboards-own-" + name)} /> };
}

export function LayoutPage() {
  onKey(({ key }) => {
    if (dialogOpen() || key !== "Escape" || !selected()) return;
    select(null);
    return true;
  });
  return (
    <view class="grow flex-col gap-4">
      <view class="absolute inset-0" focusable={false} onClick={() => select(null)} />
      <DeadKeys />
      {() => (
        <Board
          geometry={() => guessGeometry(layout().id === "accents" ? "us" : "al")}
          levels={shown}
          underneath={deadKey() ? levelsOf : undefined}
          layer={layer}
          label={labelOf}
          selected={selected}
          pressed={pressed}
          onPress={press}
          panel={panel}
        />
      )}
      <Try label={t("keyboards-try-layout-placeholder")} />
    </view>
  );
}
