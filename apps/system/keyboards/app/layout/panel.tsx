import { createMemo } from "@lantharos/adler";
import { colors, createTooltip, IconButton, t } from "@lantharos/kontur";
import { Glyph } from "../board/cap.tsx";
import { describe, describeLevel, levelName } from "../board/describe.ts";
import { EMPTY } from "../board/levels.ts";
import type { AltGr, Sign } from "../commands.ts";
import { Chips } from "./chips.tsx";
import type { LayoutEditor } from "./editor.ts";
import { altGrPlaces, jobOf, jobsOf, withJob, type JobKey } from "./jobs.ts";

const SLOT = 74;
const PADDING = 5;
const GAP = 2;
const ALL = [0, 1, 2, 3];

/** The levels that can be changed: all of them, or after a dead key the ones it can follow. */
export const slotsOf = (editor: LayoutEditor, name: string) =>
  editor.openDead() ? ALL.filter((level) => editor.levels(name)[level]!.kind === "character") : ALL;

export const keyPanelWidth = (count: number) => count * (SLOT + GAP) - GAP + 2 * PADDING;

interface SlotProps {
  editor: LayoutEditor;
  name: string;
  level: number;
  press: (level: number) => void;
}

function Slot({ editor, name, level, press }: SlotProps) {
  const typed = createMemo(() => editor.levels(name)[level]!);
  const pair = createMemo(() => editor.openDead()?.pairs.find(({ base }) => base === typed().text));
  const made = (): Sign => {
    if (!editor.openDead()) return typed();
    const next = pair()?.next && editor.own(pair()!.next!);
    if (next) return { keysym: next.keysym, text: next.symbol, kind: "dead" };
    return pair() ? { keysym: "", text: pair()!.text, kind: "character" } : EMPTY;
  };
  const picked = () => editor.level() === level;
  const title = () => {
    const dead = editor.openDead();
    return dead ? `${dead.name}, ${typed().text}` : describeLevel(level, describe(typed(), editor.layout().dead));
  };
  const { hover, tooltip } = createTooltip(title);
  return (
    <view
      class="flex-col justify-between px-2 pt-1 pb-0.5 rounded-small"
      focusable={false}
      style={() => ({
        width: SLOT,
        height: 54,
        background: picked() ? colors.selected : undefined,
        hover: picked() ? undefined : { background: colors.hover },
      })}
      accessibility={() => ({ role: "button", label: title(), checked: picked() })}
      onHover={hover}
      onClick={() => {
        hover(false);
        press(level);
      }}
    >
      <view class="text-muted truncate" style={{ fontSize: 11 }}>
        {() => (editor.openDead() ? typed().text : levelName(level))}
      </view>
      <view class="truncate">{() => <Glyph symbol={made()} size={21} />}</view>
      {() =>
        made().kind === "dead" && (
          <view class="absolute" style={{ inset: [null, -2, -2, null] }}>
            <IconButton
              icon="arrow-right"
              size={14}
              label={t("keyboards-inspector-edit-dead")}
              onClick={() => editor.showDead(made().keysym)}
            />
          </view>
        )
      }
      {tooltip}
    </view>
  );
}

/** What a key types on each level, or what it makes after the open dead key. */
export function KeyPanel({ editor, name, press }: Omit<SlotProps, "level">) {
  return (
    <view
      style={{ padding: [PADDING, PADDING, PADDING, PADDING], gap: GAP }}
      accessibility={{ role: "group", label: t("keyboards-inspector-label") }}
    >
      {slotsOf(editor, name).map((level) => (
        <Slot editor={editor} name={name} level={level} press={press} />
      ))}
    </view>
  );
}

const altGrName = (place: AltGr) => t(`keyboards-place-${place}`);

/** Room for a few choices on one line, or for more of them on two. */
export const jobPanelWidth = ({ length }: readonly unknown[]) => (length > 4 ? 452 : length * 84);

/** What a key that types nothing does. The key that is AltGr says where else it could be. */
export function JobPanel({ editor, name }: { editor: LayoutEditor; name: JobKey }) {
  const own = t(`keyboards-own-${name.toLowerCase() as Lowercase<JobKey>}`);
  const options = () => editor.layout().options;
  const job = createMemo(() => jobOf(name, options(), editor.altGr()));
  return () =>
    job() === "altgr" ? (
      <view class="flex-col gap-1.5 p-2 pt-2.5">
        <view class="text-caption text-muted px-2">{t("keyboards-altgr-is-on")}</view>
        <Chips
          label={t("keyboards-altgr-is-on")}
          options={altGrPlaces.map((place) => [place, altGrName(place)] as const)}
          current={() => options().altgr}
          choose={(altgr) => editor.setOptions({ ...options(), altgr })}
        />
      </view>
    ) : (
      <view class="flex-col p-2">
        <Chips
          label={own}
          options={jobsOf(name, editor.altGr()).map(
            (each) => [each, each === "own" ? own : t(`keyboards-job-${each}`)] as const,
          )}
          current={job}
          choose={(next) => editor.setOptions(withJob(name, next, options()))}
        />
      </view>
    );
}
