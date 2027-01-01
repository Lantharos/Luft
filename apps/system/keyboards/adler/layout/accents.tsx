import { createMemo, createSignal, For, untrack, type Accessor } from "@lantharos/adler";
import {
  Button,
  colors,
  createTooltip,
  Icon,
  MenuButton,
  Select,
  t,
  ToolbarButton,
  type MenuItem,
} from "@luft/kontur";
import { openDeadDetails } from "../dialogs/deadKey.tsx";
import { openResults } from "../dialogs/results.tsx";
import type { ComposeKey, DeadKey } from "../types.ts";
import type { LayoutEditor } from "./editor.ts";
import { pairProblems } from "./issues.ts";
import { composePlaces } from "./jobs.ts";
import { onLetter } from "./letters.ts";
import { chord, placesOf } from "./table.ts";

const PILL = 42;
/** Room for what’s at the end of the row. */
const ACTIONS = 250;

interface PillProps {
  label: Accessor<string>;
  active: Accessor<boolean>;
  /** Nothing for the keys as they are. */
  sign?: Accessor<string>;
  problem?: Accessor<boolean>;
  show: () => void;
}

function Pill({ label, active, sign, problem, show }: PillProps) {
  const { hover, tooltip } = createTooltip(label);
  const ink = () => (active() ? colors.text : colors.muted);
  return (
    <view
      class="h-10 items-center justify-center rounded-full"
      style={() => ({
        width: PILL,
        background: active() ? colors.selected : undefined,
        hover: active() ? undefined : { background: colors.hover },
      })}
      accessibility={() => ({ role: "radio", label: label(), checked: active() })}
      onHover={hover}
      onClick={() => {
        hover(false);
        show();
      }}
    >
      {sign ? (
        <view style={() => ({ fontSize: 19, fontWeight: 500, color: ink() })}>{sign}</view>
      ) : (
        <Icon name="keyboard" size={19} color={ink} />
      )}
      {() => problem?.() && <view class="absolute size-1.5 rounded-full bg-danger" style={{ inset: [7, 7, null, null] }} />}
      {tooltip}
    </view>
  );
}

/** A dead key’s name and the keys that type it, such as “Grave, AltGr + `”. */
function titleOf(editor: LayoutEditor, { keysym, name }: DeadKey) {
  const { keys } = editor.layout();
  const [place] = placesOf(keys, keysym);
  return place ? t("keyboards-dead-typed", { name, keys: chord(keys, place) }) : t("keyboards-issue-unplaced", { name });
}

const deadMenu = (editor: LayoutEditor, dead: DeadKey, placed: boolean): MenuItem[][] => [
  [
    ...(editor.own(dead.keysym)
      ? [{ label: t("keyboards-details"), icon: "pencil", run: () => openDeadDetails(editor, dead.keysym) }]
      : []),
    ...(placed
      ? [{ label: t("keyboards-dead-place-again"), icon: "keyboard", run: () => editor.place(dead.keysym) }]
      : []),
    { label: t("keyboards-dead-add-capitals"), icon: "case-sensitive", run: () => void editor.addCapitals(dead) },
  ],
  [
    {
      label: t("keyboards-dead-remove"),
      icon: "trash-2",
      destructive: true,
      run: () => editor.removeDead(dead.keysym),
    },
  ],
];

function OpenActions({ editor, dead }: { editor: LayoutEditor; dead: DeadKey }) {
  const placed = placesOf(editor.layout().keys, dead.keysym).length > 0;
  return (
    <view class="items-center gap-1 shrink-0">
      {!placed && <Button label={t("keyboards-dead-place")} onClick={() => editor.place(dead.keysym)} />}
      <Button label={t("keyboards-dead-all")} onClick={() => openResults(editor)} />
      <MenuButton icon="ellipsis" label={t("keyboards-more")} toolbar groups={() => deadMenu(editor, dead, placed)} />
    </view>
  );
}

const composeName = (place: ComposeKey) =>
  place === "none"
    ? t("keyboards-settings-none")
    : place === "sclk" || place === "prsc"
      ? t("keyboards-own-" + place.toUpperCase())
      : t("keyboards-place-" + place);

function Compose({ editor }: { editor: LayoutEditor }) {
  const options = () => editor.layout().options;
  return (
    <view class="items-center gap-2.5 shrink-0">
      <view class="text-body text-muted">{t("keyboards-key-compose")}</view>
      <Select<ComposeKey>
        label={t("keyboards-key-compose")}
        current={() => options().compose}
        options={composePlaces.map((place) => [place, composeName(place)] as const)}
        choose={(compose) => editor.setOptions({ ...options(), compose })}
      />
    </view>
  );
}

/** The keys as they are, or as they are right after one of the dead keys. */
export function Accents({ editor }: { editor: LayoutEditor }) {
  const { deadKeys, deadKey, showDead, letters } = editor;
  const [width, resize] = createSignal(0);
  const room = createMemo(() => Math.max(1, Math.floor((width() - ACTIONS) / PILL) - 3));
  const sign = (dead: DeadKey) => onLetter(dead, letters());
  const active = (dead: DeadKey) => dead.keysym === deadKey();
  /** The ones there’s room for, with the open one always among them. */
  const shown = createMemo(() => {
    const all = deadKeys();
    const first = all.slice(0, room());
    const open = all.slice(room()).find(active);
    return open ? [...first.slice(0, -1), open] : first;
  });
  const rest = (): MenuItem[][] => [
    deadKeys()
      .filter((dead) => !shown().includes(dead))
      .map((dead) => ({
        label: dead.name,
        leading: () => <view class="text-label w-4">{sign(dead)}</view>,
        run: () => showDead(dead.keysym),
      })),
  ];
  async function add() {
    const { keysym } = await editor.addDead();
    showDead(keysym);
    openDeadDetails(editor, keysym);
  }
  const placed = createMemo(() => editor.own(editor.placing()) ?? deadKeys().find(({ keysym }) => keysym === editor.placing()));
  return (
    <view class="items-center gap-3 shrink-0" style={{ height: 40 }} onLayout={resize}>
      {() => {
        const dead = placed();
        if (dead)
          return (
            <>
              <view class="grow text-label font-medium pl-2">{t("keyboards-placing", { name: dead.name })}</view>
              <Button label={t("keyboards-cancel")} onClick={() => editor.place(null)} />
            </>
          );
        return (
          <>
            <view class="items-center" focusGroup accessibility={{ role: "group", label: t("keyboards-layout-tab-dead") }}>
              <Pill
                label={() => t("keyboards-layout-tab-keys")}
                active={() => !editor.openDead()}
                show={() => showDead(null)}
              />
              <For each={shown} by={({ keysym }) => keysym}>
                {(dead) => (
                  <Pill
                    label={() => titleOf(editor, dead())}
                    active={() => active(dead())}
                    sign={() => sign(dead())}
                    problem={() => !!editor.own(dead().keysym) && pairProblems(dead()).size > 0}
                    show={() => showDead(untrack(dead).keysym)}
                  />
                )}
              </For>
              {() =>
                deadKeys().length > room() && (
                  <MenuButton icon="chevron-down" label={t("keyboards-more")} toolbar groups={rest} />
                )
              }
              <ToolbarButton icon="plus" label={t("keyboards-dead-new")} onClick={() => void add()} />
            </view>
            <view class="grow" />
            {() => {
              const open = editor.openDead();
              return open ? <OpenActions editor={editor} dead={open} /> : <Compose editor={editor} />;
            }}
          </>
        );
      }}
    </view>
  );
}
