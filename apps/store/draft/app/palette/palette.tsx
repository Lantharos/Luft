import { createEffect, createSignal, onKey, untrack } from "@lantharos/adler";
import { colors, createSelection, DialogSurface, Icon, Keys, List, openDialog, SearchField, t } from "@lantharos/kontur";
import { indexFiles, type Bit } from "../commands.ts";
import { folder } from "../folder/tree.ts";
import { keyNames } from "./keys.ts";
import { commandItems, fileItems, lineItems, type Item } from "./sources.ts";

const ROW = 40;
const SHOWN = 9;

const marked = (bits: Bit[]) =>
  bits.map(({ text, found }) => ({ text, color: found ? colors.accent : undefined, weight: found ? 650 : undefined }));

function Line({ item }: { item: () => Item }) {
  return (
    <view class="grow min-w-0 items-center gap-2.5 pl-3 pr-1.5">
      {() => {
        const { icon } = item();
        return icon && <Icon name={icon} size={16} color={colors.muted} />;
      }}
      <view class="shrink-0 text-label font-medium" spans={() => marked(item().name)} />
      <view class="grow min-w-0 text-caption text-muted truncate" spans={() => marked(item().detail ?? [])} />
      {() => {
        const { keys } = item();
        return keys && <Keys keys={keyNames(keys)} />;
      }}
    </view>
  );
}

/** Finds files by name, commands after a > and lines after a colon. */
function Palette({ start, onClose }: { start: string; onClose: () => void }) {
  const [written, write] = createSignal(start);
  const [items, setItems] = createSignal<Item[]>([]);
  const [indexed, setIndexed] = createSignal(false);
  const selection = createSelection(items, ({ key }) => key, { multiple: false });
  const show = (found: Item[]) => {
    setItems(found);
    selection.select(found[0]?.key ?? null);
  };
  const root = untrack(folder);
  if (root) void indexFiles(root).then(() => setIndexed(true));

  let turn = 0;
  createEffect(() => {
    const now = ++turn;
    const text = written().trimStart();
    if (text.startsWith(">")) show(commandItems(text.slice(1)));
    else if (text.startsWith(":")) show(lineItems(text.slice(1)));
    else void fileItems(text.trim(), indexed()).then((found) => now === turn && show(found));
  });

  const choose = ({ run }: Item) => {
    onClose();
    run();
  };
  onKey(({ key }) => {
    if (key !== "Up" && key !== "Down") return;
    const next = items()[Math.max(0, selection.index() + (key === "Down" ? 1 : -1))];
    if (next) selection.select(next.key);
  });
  return (
    <DialogSurface title={t("draft-sidebar-go-to-file")} width={580} onClose={onClose}>
      <view class="p-3 pb-2">
        <SearchField
          autoFocus
          label={t("draft-sidebar-go-to-file")}
          value={written}
          onChange={write}
          onSubmit={() => {
            const [picked] = selection.items();
            if (picked) choose(picked);
          }}
        />
      </view>
      <view class="flex-col pb-2" style={{ height: ROW * SHOWN + 8 }}>
        <List
          label={t("draft-sidebar-go-to-file")}
          items={items}
          selection={selection}
          rowHeight={ROW}
          margin={8}
          openOnClick
          onOpen={choose}
          empty={() => (
            <view class="absolute inset-0 items-center justify-center text-body text-muted">
              {() => written() && t("draft-palette-nothing")}
            </view>
          )}
        >
          {(item) => <Line item={item} />}
        </List>
      </view>
    </DialogSurface>
  );
}

/** Opens the palette with a start of what to look for, such as > for commands. */
export const showPalette = (start = "") => void openDialog((close) => <Palette start={start} onClose={close} />);
