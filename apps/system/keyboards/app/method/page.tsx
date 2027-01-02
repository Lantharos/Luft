import { createMemo, createSignal, untrack } from "@lantharos/adler";
import { Button, Empty, IconButton, SearchField, Segmented, Select, t, TextField, ToolbarButton } from "@lantharos/kontur";
import type { Rule } from "../commands.ts";
import { EntryGrid } from "../entries/grid.tsx";
import { TryMethod } from "../try/method.tsx";
import type { Entry, MethodEditor, Table } from "./editor.ts";

const SEARCHED = 8;
const SEQUENCE_KEYS = [
  ["", () => t("keyboards-settings-none")],
  ["Multi_key", () => t("keyboards-key-compose")],
  ["grave", () => "`"],
  ["semicolon", () => ";"],
  ["backslash", () => "\\"],
] as const;

export function MethodPage({ editor }: { editor: MethodEditor }) {
  const { method, table, entries } = editor;
  const [term, search] = createSignal("");
  const [open, show] = createSignal<number | null>(null);
  const found = createMemo(() => {
    const wanted = term().trim().toLowerCase();
    if (!wanted) return entries();
    return entries().filter(({ keys, text }) => keys.toLowerCase().includes(wanted) || text.toLowerCase().includes(wanted));
  });
  const filled = createMemo(() => found().length > 0);
  const some = createMemo(() => entries().length > 0);
  const searchable = createMemo(() => entries().length >= SEARCHED);

  function turnTo(uid: number | null) {
    const left = untrack(entries).find((entry) => entry.uid === untrack(open));
    show(uid);
    if (left && left.uid !== uid) editor.close(left);
  }
  function add() {
    search("");
    turnTo(null);
    show(editor.add());
  }
  /** Goes on with another entry after the last one, so that many can be written in a row. */
  function done({ uid, keys, text }: Entry) {
    if (keys && text && uid === entries().at(-1)?.uid) add();
    else turnTo(null);
  }

  const fields = (entry: () => Entry) => {
    const { uid, keys } = untrack(entry);
    const field = (part: keyof Rule, label: string, first = false) => (
      <view class="grow w-0 flex-col">
        <TextField
          autoFocus={first}
          label={label}
          value={() => entry()[part] ?? ""}
          onChange={(text) => editor.update(uid, part, text)}
          onSubmit={() => done(entry())}
          onCancel={() => turnTo(null)}
        />
      </view>
    );
    return (
      <>
        {field("keys", t("keyboards-entry-keys"), !keys)}
        {field("text", t("keyboards-entry-text"), !!keys)}
        {table() === "rules" && field("after", t("keyboards-entry-after"))}
        <IconButton
          icon="trash-2"
          label={t("keyboards-remove")}
          onClick={() => {
            show(null);
            editor.remove(uid);
          }}
        />
      </>
    );
  };

  return (
    <view class="grow min-h-0 flex-col gap-4 px-5 pt-1.5 pb-5">
      <view class="items-center gap-2 shrink-0">
        <Segmented<Table>
          label={t("keyboards-tabs")}
          value={table}
          onChange={(next) => {
            turnTo(null);
            search("");
            editor.show(next);
          }}
          options={(["rules", "words", "sequences"] as const).map(
            (each) => [each, t(`keyboards-method-tab-${each}`)] as const,
          )}
        />
        <view class="grow" />
        {() =>
          table() === "sequences" && (
            <>
              <view class="text-body text-muted">{t("keyboards-sequences-after")}</view>
              <Select<string>
                label={t("keyboards-method-sequence-key")}
                value={() => method().compose}
                options={SEQUENCE_KEYS.map(([key, name]) => [key, name()] as const)}
                onChange={(key) => editor.setDetail("compose", key)}
              />
            </>
          )
        }
        {() =>
          searchable() && (
            <view class="flex-col" style={{ width: 170 }}>
              <SearchField label={t("keyboards-search")} value={term} onChange={search} />
            </view>
          )
        }
        {() => some() && <ToolbarButton icon="plus" label={t(`keyboards-method-${table()}-add`)} onClick={add} />}
      </view>
      {() => {
        const shown = table();
        if (filled())
          return (
            <EntryGrid
              label={t(`keyboards-method-tab-${shown}`)}
              items={found}
              by={({ uid }) => uid}
              from={({ keys }) => keys}
              to={({ text }) => text}
              problem={({ uid }) => (editor.repeated().has(uid) ? t("keyboards-entry-repeated") : undefined)}
              open={open}
              show={turnTo}
              fields={fields}
              fieldsWidth={shown === "rules" ? 460 : 360}
            />
          );
        return term().trim() ? (
          <Empty icon="search" title={t("keyboards-no-matches")} />
        ) : (
          <Empty
            icon="whole-word"
            title={t(`keyboards-method-${shown}-empty`)}
            action={<Button label={t(`keyboards-method-${shown}-add`)} onClick={add} />}
          />
        );
      }}
      <TryMethod editor={editor} />
    </view>
  );
}
