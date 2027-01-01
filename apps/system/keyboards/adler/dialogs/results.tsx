import { createMemo, createSignal } from "@lantharos/adler";
import { Dialog, Empty, IconButton, MenuButton, openDialog, SearchField, t, TextField, type MenuItem } from "@luft/kontur";
import { EntryGrid } from "../entries/grid.tsx";
import type { LayoutEditor } from "../layout/editor.ts";
import { complain } from "../state/notice.ts";
import type { Pair } from "../types.ts";

const SEARCHED = 12;

interface Result {
  pair: Pair;
  index: number;
}

const last = (text: string) => [...text].at(-1) ?? "";

function Results({ editor, close }: { editor: LayoutEditor; close: () => void }) {
  const dead = editor.openDead;
  const [term, search] = createSignal("");
  const [open, show] = createSignal<number | null>(null);
  const all = createMemo<Result[]>(() => dead()?.pairs.map((pair, index) => ({ pair, index })) ?? []);
  const found = createMemo(() => {
    const wanted = term().trim();
    if (!wanted) return all();
    return all().filter(
      ({ pair: { base, text } }) =>
        base.includes(wanted) || text.includes(wanted) || base.toLowerCase() === wanted.toLowerCase(),
    );
  });
  const filled = createMemo(() => found().length > 0);
  const searchable = createMemo(() => all().length >= SEARCHED);
  const problems = createMemo(() => (dead() ? editor.problems(dead()!) : new Map<number, string>()));
  const change = (what: string, apply: (pairs: Pair[]) => Pair[]) =>
    void editor
      .changeDead(what, dead()!.keysym, (now) => ({ ...now, pairs: apply(now.pairs) }))
      .catch(complain);
  const update = (index: number, part: Partial<Pair>) =>
    change(`pair:${index}:${Object.keys(part).join()}`, (pairs) =>
      pairs.with(index, { ...pairs[index]!, ...part }),
    );
  function add() {
    const index = all().length;
    search("");
    change("pair:add", (pairs) => [...pairs, { base: "", text: "" }]);
    show(index);
  }
  function remove(index: number) {
    show(null);
    change(`pair:remove:${index}`, (pairs) => pairs.toSpliced(index, 1));
  }
  const nextOf = ({ next }: Pair) => (next ? editor.own(next) : undefined);

  const menu = ({ pair, index }: Result): MenuItem[][] => [
    [
      ...editor
        .layout()
        .dead.filter(({ keysym }) => keysym !== dead()!.keysym && keysym !== pair.next)
        .map(({ keysym, name }) => ({
          label: t("keyboards-pair-lead-into", { name }),
          run: () => update(index, { next: keysym, text: "" }),
        })),
      ...(pair.next ? [{ label: t("keyboards-pair-make-text"), run: () => update(index, { next: undefined }) }] : []),
    ],
    [{ label: t("keyboards-remove"), icon: "trash-2", destructive: true, run: () => remove(index) }],
  ].filter((group) => group.length);

  const fields = (result: () => Result) => {
    const { pair, index } = result();
    const leads = createMemo(() => nextOf(result().pair)?.name);
    return (
      <>
        <view class="shrink-0 flex-col" style={{ width: 64 }}>
          <TextField
            autoFocus={!pair.base}
            label={t("keyboards-pair-key")}
            value={() => result().pair.base}
            onChange={(text) => update(index, { base: last(text) })}
            onSubmit={() => show(null)}
            onCancel={() => show(null)}
          />
        </view>
        {() =>
          leads() ? (
            <view class="grow min-w-0 text-body font-medium px-2 truncate">
              {t("keyboards-pair-leads-into", { name: leads()! })}
            </view>
          ) : (
            <view class="grow w-0 flex-col">
              <TextField
                autoFocus={!!pair.base}
                label={t("keyboards-pair-makes")}
                value={() => result().pair.text}
                onChange={(text) => update(index, { text })}
                onSubmit={() => show(null)}
                onCancel={() => show(null)}
              />
            </view>
          )
        }
        <MenuButton icon="ellipsis" label={t("keyboards-pair-options")} groups={() => menu(result())} />
      </>
    );
  };

  return (
    <Dialog title={() => dead()?.name ?? ""} size="large" onClose={close}>
      <view class="items-center gap-2">
        <view class="grow w-0 flex-col">
          {() =>
            searchable() && (
              <SearchField
                label={t("keyboards-pair-search")}
                value={term}
                onChange={(text) => {
                  show(null);
                  search(text);
                }}
              />
            )
          }
        </view>
        <IconButton icon="plus" label={t("keyboards-pair-add")} onClick={add} />
      </view>
      <view class="flex-col" style={{ height: 380 }}>
        {() =>
          filled() ? (
            <EntryGrid
              label={t("keyboards-dead-all")}
              items={found}
              by={({ index }) => index}
              from={({ pair }) => pair.base}
              to={({ pair }) => nextOf(pair)?.symbol ?? pair.text}
              problem={({ index }) => problems().get(index)}
              open={open}
              show={show}
              fields={fields}
              fieldsWidth={280}
            />
          ) : (
            <Empty icon="case-sensitive" title={all().length ? t("keyboards-no-matches") : t("keyboards-results-empty")} />
          )
        }
      </view>
    </Dialog>
  );
}

/** Everything the open dead key makes. */
export const openResults = (editor: LayoutEditor) =>
  void openDialog((close) => <Results editor={editor} close={close} />);
