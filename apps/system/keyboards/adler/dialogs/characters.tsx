import { createEffect, createMemo, createSignal, onKey, untrack } from "@lantharos/adler";
import { Button, createSelection, createTooltip, Dialog, List, openDialog, SearchField, t } from "@lantharos/kontur";
import type { LayoutEditor } from "../layout/editor.ts";
import { standardTables } from "../layout/standard.ts";
import { signOf } from "../layout/table.ts";
import { findCharacters, type Character } from "../state/characters.ts";
import { complain } from "../state/notice.ts";
import { ask } from "../state/request.ts";
import { EMPTY, type Sign } from "../types.ts";
import { openAccents } from "./accents.tsx";

const COLUMNS = 11;
const HEIGHT = 420;
const COMPOSE: Sign = { keysym: "Multi_key", text: "Compose", kind: "compose" };
const KEY_NAME = /^[A-Za-z][A-Za-z0-9_]+$/;

function Cell({ character }: { character: () => Character }) {
  const { hover, tooltip } = createTooltip(() => character().name);
  return (
    <view class="absolute inset-0 items-center justify-center" onHover={hover}>
      <view style={{ fontSize: 21 }}>{() => character().text}</view>
      {tooltip}
    </view>
  );
}

interface PickerProps {
  editor: LayoutEditor;
  pick: (sign: Sign) => void;
  close: () => void;
}

/** What a key can do besides typing a character. After an accent, only another one of the layout’s own can follow. */
function Others({ editor, pick }: Pick<PickerProps, "editor" | "pick">) {
  const open = editor.openDead();
  const own = () => editor.layout().dead.filter(({ keysym }) => keysym !== open?.keysym);
  const accents = createMemo(() => editor.inOrder(open ? own() : [...own(), ...standardTables().values()]));
  const choose = () =>
    openAccents({
      editor,
      title: t("keyboards-accents"),
      accents,
      choose: (accent) => pick(signOf(accent)),
      add: open ? undefined : () => void editor.addDead().then((dead) => pick(signOf(dead)), complain),
    });
  return (
    <view class="gap-2 shrink-0">
      {() => accents().length > 0 && <Button label={t("keyboards-accent-pick")} onClick={choose} />}
      {!open && <Button label={t("keyboards-key-compose")} onClick={() => pick(COMPOSE)} />}
      <Button label={t("keyboards-symbol-nothing")} onClick={() => pick(EMPTY)} />
    </view>
  );
}

function Characters({ editor, pick, close }: PickerProps) {
  const [term, search] = createSignal("");
  const [key, setKey] = createSignal<Sign | null>(null);
  const found = createMemo(() => findCharacters(term()));
  const selection = createSelection(found, ({ text }) => text, { multiple: false });
  const choose = (sign: Sign) => {
    close();
    pick(sign);
  };
  const describe = (given: { text: string } | { keysym: string }) => ask<Sign>("layouts", "describe", given);
  const take = ({ text }: Character) => void describe({ text }).then(choose, complain);
  createEffect(() => {
    const name = term().trim();
    const best = found()[0];
    untrack(() => selection.select(name && best ? best.text : null));
  });
  createEffect(() => {
    const name = term().trim();
    untrack(() => setKey(null));
    if (!KEY_NAME.test(name) || editor.openDead()) return;
    describe({ keysym: name }).then(
      (sign) => {
        if (untrack(term).trim() === name && sign.kind === "function") setKey(sign);
      },
      () => {},
    );
  });
  onKey(({ key }) => {
    if (key !== "Up" && key !== "Down") return;
    const at = selection.index();
    const next = found()[at === -1 ? 0 : Math.max(0, at + (key === "Down" ? COLUMNS : -COLUMNS))];
    if (next) selection.select(next.text);
  });
  return (
    <Dialog title={t("keyboards-picker")} size="large" onClose={close}>
      <SearchField
        autoFocus
        label={t("keyboards-picker-search")}
        value={term}
        onChange={search}
        onSubmit={() => {
          const [best] = selection.items();
          if (key()) choose(key()!);
          else if (best) take(best);
        }}
      />
      <view class="flex-col gap-4" style={{ height: HEIGHT }}>
        {() => !term().trim() && <Others editor={editor} pick={choose} />}
        {() => {
          const named = key();
          return (
            named && (
              <view class="gap-2">
                <Button label={t("keyboards-picker-named", { keysym: named.keysym })} onClick={() => choose(named)} />
              </view>
            )
          );
        }}
        <view class="grow min-h-0 flex-col" style={{ margin: [0, -8, -8, -8] }}>
          <List
            label={t("keyboards-picker")}
            items={found}
            selection={selection}
            columns={() => COLUMNS}
            rowHeight={44}
            margin={0}
            name={({ name }) => name}
            onOpen={take}
            openOnClick
            location={term}
            empty={() => (
              <view class="absolute inset-0 items-center justify-center text-body text-muted">
                {() => term().trim() && t("keyboards-no-matches")}
              </view>
            )}
          >
            {(character) => <Cell character={character} />}
          </List>
        </view>
      </view>
    </Dialog>
  );
}

/** Asks what a key types, or what comes after the open dead key. */
export const openCharacters = (editor: LayoutEditor, pick: (sign: Sign) => void) =>
  openDialog((close) => <Characters editor={editor} pick={pick} close={close} />);
