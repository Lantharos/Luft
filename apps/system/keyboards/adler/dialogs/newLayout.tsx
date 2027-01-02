import { createEffect, createMemo, createSignal, onKey, untrack } from "@lantharos/adler";
import { Button, createSelection, Dialog, IconButton, List, openDialog, SearchField, t, TextField } from "@lantharos/kontur";
import { Board } from "../board/board.tsx";
import { guessGeometry } from "../board/geometry.ts";
import { shapeOf } from "../layout/shape.ts";
import { layouts, mainSource } from "../state/library.ts";
import { complain } from "../state/notice.ts";
import { openPage } from "../state/page.ts";
import { ask } from "../state/request.ts";
import { NOTHING, type Layout, type LayoutEntry } from "../types.ts";

interface Choice extends Pick<LayoutEntry, "id" | "name"> {
  kind: "user" | "system";
}

const ROW = 40;
const USUAL = "us";

function NewLayout({ from, close }: { from?: string; close: () => void }) {
  const [system, setSystem] = createSignal<LayoutEntry[]>([]);
  const [term, search] = createSignal("");
  const [typed, setTyped] = createSignal<string | null>(null);
  const [shown, show] = createSignal<Layout | null>(null);
  const [busy, work] = createSignal(false);
  const choices = createMemo<Choice[]>(() => [
    ...layouts().map(({ id, name }) => ({ kind: "user" as const, id, name })),
    ...system().map(({ id, name }) => ({ kind: "system" as const, id, name })),
  ]);
  const found = createMemo(() => {
    const wanted = term().trim().toLocaleLowerCase();
    return wanted ? choices().filter(({ name }) => name.toLocaleLowerCase().includes(wanted)) : choices();
  });
  const selection = createSelection(found, ({ kind, id }) => `${kind}:${id}`, { multiple: false });
  const chosen = createMemo(() => selection.items()[0]);
  const name = () => typed() ?? (chosen() ? t("keyboards-new-layout-default-name", { name: chosen()!.name }) : "");
  const ready = () => !!chosen() && !!name().trim() && !busy();

  ask<LayoutEntry[]>("layouts", "system").then((all) => {
    setSystem(all);
    const wanted = from ?? mainSource() ?? USUAL;
    const first = choices().find(({ id }) => id === wanted) ?? choices().find(({ id }) => id === USUAL);
    if (first) selection.select(selection.by(first));
  }, complain);
  createEffect(() => {
    const choice = chosen();
    if (!choice) return;
    ask<Layout>("layouts", "view", { id: choice.id }).then((layout) => {
      if (untrack(chosen) === choice) show(layout);
    }, complain);
  });
  onKey(({ key }) => {
    if (key !== "Up" && key !== "Down") return;
    const next = found()[Math.max(0, selection.index() + (key === "Down" ? 1 : -1))];
    if (next) selection.select(selection.by(next));
  });

  async function make(kind: "create" | "import", given: object = {}) {
    work(true);
    try {
      const layout = await ask<Layout | null>("layouts", kind, given);
      if (layout) {
        close();
        void openPage({ kind: "layout", id: layout.id });
      }
    } catch (error) {
      complain(error);
    } finally {
      work(false);
    }
  }
  function create() {
    if (!ready()) return;
    const { kind, id } = chosen()!;
    void make("create", { name: name().trim(), from: { kind, id } });
  }

  return (
    <Dialog
      title={t("keyboards-new-layout")}
      size="large"
      onClose={close}
      actions={
        <>
          <view class="grow w-0 flex-col">
            <TextField label={t("keyboards-name")} value={name} onChange={setTyped} onSubmit={create} />
          </view>
          <Button primary label={t("keyboards-create")} disabled={() => !ready()} onClick={create} />
        </>
      }
    >
      <Board
        geometry={() => shapeOf(shown()?.id ?? "") ?? guessGeometry(shown()?.base ?? shown()?.id ?? null)}
        levels={(key) => shown()?.keys[key] ?? NOTHING}
        layer={() => 0}
      />
      <view class="items-center gap-2">
        <view class="grow w-0 flex-col">
          <SearchField
            autoFocus
            label={t("keyboards-new-layout-search")}
            value={term}
            onChange={(text) => {
              search(text);
              const [best] = found();
              if (best && !chosen()) selection.select(selection.by(best));
            }}
            onSubmit={create}
          />
        </view>
        <IconButton icon="file-up" label={t("keyboards-import-file")} disabled={busy} onClick={() => void make("import")} />
      </view>
      <view class="flex-col" style={{ height: 4 * ROW, margin: [-8, -10, 0, -10] }}>
        <List
          label={t("keyboards-new-layout-start-from")}
          items={found}
          selection={selection}
          rowHeight={ROW}
          margin={0}
          name={({ name }) => name}
          onOpen={create}
          empty={() => (
            <view class="absolute inset-0 items-center justify-center text-body text-muted">
              {() => term().trim() && t("keyboards-no-matches")}
            </view>
          )}
        >
          {(choice) => (
            <view class="grow min-w-0 items-center px-3 text-label">
              <view class="truncate">{() => choice().name}</view>
            </view>
          )}
        </List>
      </view>
    </Dialog>
  );
}

/** Makes a layout out of another one, such as the one in `from`. */
export const openNewLayout = (from?: string) => void openDialog((close) => <NewLayout from={from} close={close} />);
