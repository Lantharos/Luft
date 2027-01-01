import { createSignal } from "@lantharos/adler";
import { Attached, attachedGap, beside, colors, IconButton, picked, Segmented, Select, t, TextField, ToolbarButton } from "@luft/kontur";
import { method } from "../state.ts";
import { Try } from "../try.tsx";

type Table = "rules" | "words" | "sequences";
interface Entry {
  keys: string;
  text: string;
  after?: string;
}

const GAP = 8;
const TILE = 56;
const NARROWEST = 168;
const PANEL = 62;

function Tile({ entry, open, onClick }: { entry: Entry; open: () => boolean; onClick: () => void }) {
  return (
    <view
      class="grow items-center gap-2.5 px-4 rounded-row"
      style={() => ({
        background: open() ? picked() : colors.raised,
        hover: open() ? undefined : { background: colors.hover },
      })}
      accessibility={() => ({ role: "button", label: `${entry.keys} ${entry.text}`, checked: open() })}
      onClick={onClick}
    >
      <view class="text-body text-muted" style={{ family: "mono" }}>{entry.keys}</view>
      <view class="grow" />
      <view class="min-w-0 truncate" style={{ fontSize: entry.text.length > 3 ? 15 : 21, fontWeight: 500 }}>{entry.text}</view>
    </view>
  );
}

function Fields({ entry, conditional }: { entry: Entry; conditional: boolean }) {
  return (
    <view class="items-center gap-2 pl-3 pr-2" style={{ height: PANEL }}>
      <view class="grow w-0"><TextField label={t("keyboards-entry-keys")} value={() => entry.keys} onChange={() => {}} /></view>
      <view class="grow w-0"><TextField label={t("keyboards-entry-text")} value={() => entry.text} onChange={() => {}} /></view>
      {conditional && (
        <view class="grow w-0">
          <TextField label={t("keyboards-entry-after")} placeholder={t("keyboards-entry-after")} value={() => entry.after ?? ""} onChange={() => {}} />
        </view>
      )}
      <IconButton icon="trash-2" label={t("keyboards-remove")} onClick={() => {}} />
    </view>
  );
}

function Entries({ entries, conditional }: { entries: Entry[]; conditional: boolean }) {
  const [width, resize] = createSignal(0);
  const [open, show] = createSignal<number | null>(null);
  const columns = () => Math.max(1, Math.floor((width() + GAP) / (NARROWEST + GAP)));
  const size = () => (width() - GAP * (columns() - 1)) / columns();
  const at = (index: number) => ({
    left: Math.round((index % columns()) * (size() + GAP)),
    top: Math.floor(index / columns()) * (TILE + GAP),
  });
  return (
    <view
      class="grow shrink-0"
      style={() => ({ minHeight: Math.ceil(entries.length / columns()) * (TILE + GAP) - GAP })}
      onLayout={resize}
      onClick={() => show(null)}
      focusable={false}
    >
      {() =>
        width() > 0 &&
        entries.map((entry, index) => (
          <view class="absolute" style={() => ({ x: at(index).left, y: at(index).top, width: Math.round(size()), height: TILE })}>
            <Tile entry={entry} open={() => open() === index} onClick={() => show(open() === index ? null : index)} />
          </view>
        ))
      }
      {() => {
        const index = open();
        if (index === null) return null;
        const { left, top } = at(index);
        const piece = { left, width: Math.round(size()) };
        return (
          <view class="absolute flex-col" style={{ inset: [top + TILE + attachedGap, 0, null, 0] }}>
            <Attached piece={() => piece} controls={() => beside(piece, conditional ? 460 : 360, width())}>
              <Fields entry={entries[index]!} conditional={conditional} />
            </Attached>
          </view>
        );
      }}
    </view>
  );
}

export function MethodPage() {
  const [table, show] = createSignal<Table>("rules");
  return (
    <view class="grow flex-col gap-4">
      <view class="items-center gap-2">
        <Segmented<Table>
          label={t("keyboards-tabs")}
          current={table}
          choose={show}
          options={[
            ["rules", t("keyboards-method-tab-rules")],
            ["words", t("keyboards-method-tab-words")],
            ["sequences", t("keyboards-method-tab-sequences")],
          ]}
        />
        <view class="grow" />
        {() =>
          table() === "sequences" && (
            <>
              <view class="text-body text-muted">{t("keyboards-sequences-after")}</view>
              <Select label={t("keyboards-method-sequence-key")} current={() => "Multi_key"} options={[["Multi_key", "Compose"], ["grave", "`"]]} choose={() => {}} />
            </>
          )
        }
        <ToolbarButton icon="plus" label={t("keyboards-method-rules-add")} onClick={() => {}} />
      </view>
      {() => <Entries entries={method()[table()]} conditional={table() === "rules"} />}
      <view class="shrink-0" style={{ height: 96 }}>
        {() =>
          table() === "words" ? (
            <Try label={t("keyboards-try-method-placeholder")} text="Agim, " typing="mir" choices={["Mirëmëngjes", "Mirupafshim"]} />
          ) : (
            <Try label={t("keyboards-try-method-placeholder")} />
          )
        }
      </view>
    </view>
  );
}
