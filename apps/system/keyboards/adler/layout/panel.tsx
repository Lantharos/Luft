import { createSignal } from "@lantharos/adler";
import { colors, IconButton, t } from "@luft/kontur";
import { Glyph } from "../board/cap.tsx";
import { ALTGR, SHIFT } from "../board/levels.ts";
import { altGr, deadKeys, layout, levelsOf, openDead, setOptions, showDeadKey } from "../state.ts";
import type { AltGr, Sign } from "../types.ts";
import { Chips } from "./chips.tsx";
import { altGrPlaces, jobOf, jobsOf, withJob } from "./jobs.ts";

const SLOT = 102;
const PADDING = 6;
const GAP = 4;
const ALL = [0, SHIFT, ALTGR, SHIFT + ALTGR];
const levelName = (level: number) => t("keyboards-level-short-" + ["alone", "shift", "altgr", "shift-altgr"][level]);

/** The levels that can be changed: all of them, or after a dead key the ones it can follow. */
const slots = (name: string) =>
  ALL.filter((at) => (at < ALTGR || altGr()) && (!openDead() || levelsOf(name)[at]!.kind === "character"));

export const panelWidth = (name: string) => slots(name).length * (SLOT + GAP) - GAP + 2 * PADDING;

/** What a key types on each level, or what it makes after the open dead key. */
export function KeyPanel({ name }: { name: string }) {
  const [level, pick] = createSignal(0);
  const dead = openDead();
  const typed = (at: number) => levelsOf(name)[at]!;
  const made = (at: number): Sign =>
    dead
      ? { keysym: "", kind: "character", text: dead.pairs.find(({ base }) => base === typed(at).text)?.text ?? "" }
      : typed(at);
  const leads = (at: number) => !dead && deadKeys().some(({ keysym }) => keysym === typed(at).keysym);
  return (
    <view
      style={{ padding: [PADDING, PADDING, PADDING, PADDING], gap: GAP }}
      focusGroup
      accessibility={{ role: "group", label: t("keyboards-inspector-label") }}
    >
      {slots(name).map((at) => (
        <view
          class="flex-col justify-between px-2.5 pt-1.5 pb-1 rounded-small"
          style={() => ({
            width: SLOT,
            height: 74,
            background: level() === at ? colors.selected : undefined,
            hover: level() === at ? undefined : { background: colors.hover },
          })}
          accessibility={() => ({ role: "button", label: levelName(at), checked: level() === at })}
          onClick={() => pick(at)}
        >
          <view class="text-caption text-muted">{dead ? `${dead.symbol} ${typed(at).text}` : levelName(at)}</view>
          <view>{() => <Glyph symbol={made(at)} size={25} />}</view>
          {leads(at) && (
            <view class="absolute" style={{ inset: [null, 3, 4, null] }}>
              <IconButton
                icon="arrow-right"
                size={15}
                label={t("keyboards-inspector-edit-dead")}
                onClick={() => showDeadKey(typed(at).keysym)}
              />
            </view>
          )}
        </view>
      ))}
    </view>
  );
}

const altGrName = (place: AltGr) => t("keyboards-place-" + place);

/** What a key that types nothing does. */
export function JobPanel({ name, own }: { name: string; own: string }) {
  const job = () => jobOf(name, layout().options, altGr());
  return () =>
    job() === "altgr" ? (
      <view class="flex-col gap-1.5 p-2 pt-2.5">
        <view class="text-caption text-muted px-2">{t("keyboards-altgr-is-on")}</view>
        <Chips
          label={t("keyboards-altgr-is-on")}
          options={altGrPlaces.map((place) => [place, altGrName(place)] as const)}
          current={() => layout().options.altgr}
          choose={(altgr) => setOptions({ ...layout().options, altgr })}
        />
      </view>
    ) : (
      <view class="flex-col p-2">
        <Chips
          label={own}
          options={jobsOf(name, altGr()).map((each) => [each, each === "own" ? own : t("keyboards-job-" + each)] as const)}
          current={job}
          choose={(next) => setOptions(withJob(name, next, layout().options))}
        />
      </view>
    );
}
