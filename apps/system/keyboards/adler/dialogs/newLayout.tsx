import { createMemo, createSignal } from "@lantharos/adler";
import { Button, createSelection, Dialog, List, openDialog, SearchField, t } from "@luft/kontur";
import { Board } from "../board/board.tsx";
import { guessGeometry } from "../board/geometry.ts";
import sample from "../sample.ts";
import { NOTHING, type Layout } from "../types.ts";

type Entry = [id: string, name: string, short: string];
const system = sample.system as Entry[];
const drawn = sample.layouts as unknown as Layout[];

function NewLayout({ close }: { close: () => void }) {
  const [term, search] = createSignal("");
  const found = createMemo(() => system.filter(([, name]) => name.toLowerCase().includes(term().trim().toLowerCase())));
  const selection = createSelection(found, ([id]) => id, { multiple: false });
  selection.select("al");
  const chosen = createMemo(() => drawn.find(({ id }) => id === selection.items()[0]?.[0]) ?? drawn[1]!);
  return (
    <Dialog
      title={t("keyboards-new-layout")}
      size="large"
      onClose={close}
      actions={
        <>
          <Button label={t("keyboards-import-file")} onClick={() => {}} />
          <view class="grow" />
          <Button primary label={t("keyboards-create")} onClick={close} />
        </>
      }
    >
      <Board
        geometry={() => guessGeometry(chosen().id)}
        levels={(key) => chosen().keys[key] ?? NOTHING}
        layer={() => 0}
        label={() => ""}
        selected={() => null}
        pressed={() => false}
        onPress={() => undefined}
        panel={() => ({ width: 0, content: null })}
      />
      <SearchField label={t("keyboards-new-layout-search")} value={term} onChange={search} />
      <view class="flex-col" style={{ height: 200, margin: [-8, -10, 0, -10] }}>
        <List label={t("keyboards-new-layout-start-from")} items={found} selection={selection} rowHeight={40} margin={0} name={([, name]) => name}>
          {(entry) => <view class="grow min-w-0 items-center px-3 text-label truncate">{() => entry()[1]}</view>}
        </List>
      </view>
    </Dialog>
  );
}

export const openNewLayout = () => openDialog((close) => <NewLayout close={close} />);
