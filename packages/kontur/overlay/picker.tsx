import { createMemo, createSignal, onKey, type Accessor, type Child } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { textFocused } from "../input/focus.ts";
import { SearchField } from "../input/search.tsx";
import { List } from "../list/list.tsx";
import { createSelection } from "../list/selection.ts";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { Dialog } from "./dialog.tsx";

const ROW = 44;
const SEARCHED = 10;

export interface PickerProps<T> {
  title: string;
  current: Accessor<T | null>;
  options: readonly (readonly [value: T, label: string])[];
  choose: (value: T) => void;
  onClose: () => void;
  /** A picture for each choice. */
  leading?: (value: T) => Child;
  trailing?: (value: T) => Child;
  /** Other words that find a choice, besides its label. */
  terms?: (value: T) => string;
  /** Draws a choice in place of its label, such as a font’s name in the font. */
  render?: (value: T) => Child;
  /** Leaves this open after choosing, when a choice opens a dialog of its own. */
  stay?: boolean;
}

/** One of many choices, found by typing. */
export function PickerDialog<T extends string | number | boolean>(props: PickerProps<T>) {
  const { options } = props;
  const [term, search] = createSignal("");
  const matches = createMemo(() => {
    const wanted = term().trim().toLocaleLowerCase();
    const place = ([value, label]: readonly [T, string]) =>
      (label + " " + (props.terms?.(value) ?? "")).toLocaleLowerCase().indexOf(wanted);
    if (!wanted) return options;
    return [...options.filter((option) => place(option) === 0), ...options.filter((option) => place(option) > 0)];
  });
  const selection = createSelection(matches, ([value]) => value, { multiple: false });
  selection.select(props.current());
  const choose = ([value]: readonly [T, string]) => {
    if (!props.stay) props.onClose();
    if (value !== props.current()) props.choose(value);
  };
  onKey(({ key }) => {
    if (!textFocused() || (key !== "Up" && key !== "Down")) return;
    const next = matches()[Math.max(0, selection.index() + (key === "Down" ? 1 : -1))];
    if (next) selection.select(next[0]);
  });
  return (
    <Dialog title={props.title} onClose={props.onClose}>
      {options.length > SEARCHED && (
        <SearchField
          autoFocus
          label={t("ui-picker-search")}
          value={term}
          onChange={(next) => {
            search(next);
            selection.select(matches()[0]?.[0] ?? null);
          }}
          onSubmit={() => {
            const [picked] = selection.items();
            if (picked) choose(picked);
          }}
        />
      )}
      <view class="flex-col" style={{ height: Math.min(8, options.length) * ROW, margin: [0, -10, -8, -10] }}>
        <List
          label={props.title}
          items={matches}
          selection={selection}
          rowHeight={ROW}
          margin={0}
          name={([, label]) => label}
          onOpen={choose}
          openOnClick
          empty={() => (
            <view class="absolute inset-0 items-center justify-center text-body text-muted">
              {t("ui-picker-empty")}
            </view>
          )}
        >
          {(option) => (
            <view class="grow min-w-0 items-center gap-3 px-3">
              {() => props.leading?.(option()[0])}
              <view class="grow min-w-0 text-label font-medium truncate">
                {() => (props.render ? props.render(option()[0]) : option()[1])}
              </view>
              {() => props.trailing?.(option()[0])}
              {() =>
                option()[0] === props.current() ? (
                  <Icon name="check" size={16} color={colors.accent} />
                ) : (
                  props.trailing && <view class="size-4 shrink-0" />
                )
              }
            </view>
          )}
        </List>
      </view>
    </Dialog>
  );
}
