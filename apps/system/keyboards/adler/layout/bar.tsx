import { createMemo } from "@lantharos/adler";
import { Button, colors, MenuButton, t, ToolbarButton, type MenuItem } from "@luft/kontur";
import { openAccents } from "../dialogs/accents.tsx";
import { openDeadDetails } from "../dialogs/deadKey.tsx";
import { openResults } from "../dialogs/results.tsx";
import type { DeadKey } from "../types.ts";
import type { LayoutEditor } from "./editor.ts";
import { examplesOf } from "./letters.ts";
import { chord, placesOf } from "./table.ts";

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

const Key = ({ children }: { children: string }) => (
  <view
    class="items-center justify-center px-2 rounded-small text-caption font-medium text-muted"
    style={{ height: 24, minWidth: 24, background: colors.control }}
  >
    {children}
  </view>
);

/** Which accent is open, and the keys that type it. */
function OpenTitle({ editor, dead }: { editor: LayoutEditor; dead: DeadKey }) {
  const pressed = createMemo(() => {
    const { keys } = editor.layout();
    const [place] = placesOf(keys, dead.keysym);
    return place ? chord(keys, place) : [];
  });
  return (
    <view class="items-center gap-2 grow min-w-0">
      <ToolbarButton icon="arrow-left" label={t("ui-dialog-back")} onClick={() => editor.showDead(null)} />
      <view class="shrink-0" style={{ fontSize: 19, fontWeight: 500 }}>
        {examplesOf(dead, editor.letters())}
      </view>
      <view class="min-w-0 text-body text-muted truncate pl-1">{dead.name}</view>
      <view class="items-center gap-1 shrink-0 pl-2" accessibility={() => ({ role: "group", label: pressed().join(" + ") })}>
        {() => pressed().map((key) => <Key>{key}</Key>)}
      </view>
    </view>
  );
}

/** What’s being looked at: the keys as they are, or as they are right after an accent. */
export function Bar({ editor }: { editor: LayoutEditor }) {
  const { deadKeys, showDead } = editor;
  async function add() {
    const { keysym } = await editor.addDead();
    showDead(keysym);
    openDeadDetails(editor, keysym);
  }
  const choose = () =>
    openAccents({
      editor,
      title: t("keyboards-accents"),
      accents: deadKeys,
      choose: ({ keysym }) => showDead(keysym),
      add: () => void add(),
    });
  const placed = createMemo(() => editor.own(editor.placing()) ?? deadKeys().find(({ keysym }) => keysym === editor.placing()));
  return (
    <view class="items-center gap-3 shrink-0" style={{ height: 40 }}>
      {() => {
        const dead = placed();
        if (dead)
          return (
            <>
              <view class="grow text-label font-medium pl-2">{t("keyboards-placing", { name: dead.name })}</view>
              <Button label={t("keyboards-cancel")} onClick={() => editor.place(null)} />
            </>
          );
        const open = editor.openDead();
        if (open)
          return (
            <>
              <OpenTitle editor={editor} dead={open} />
              <OpenActions editor={editor} dead={open} />
            </>
          );
        return <Button label={t("keyboards-accents-open")} onClick={choose} />;
      }}
    </view>
  );
}
