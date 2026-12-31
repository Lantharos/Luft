import { onKey, shortcutKey } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { dialogOpen } from "../overlay/stack.ts";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { TextField, type FieldProps } from "./field.tsx";
import { FieldButton } from "./fieldButton.tsx";
import { focusSearch, search } from "./focus.ts";

type SearchFieldProps = Pick<
  FieldProps,
  "label" | "placeholder" | "value" | "onChange" | "onSubmit" | "onCancel" | "autoFocus" | "id"
>;

/** Narrows down a list. The button at its end clears it. */
export function SearchField(props: SearchFieldProps) {
  return (
    <TextField
      {...props}
      leading={<Icon name="search" color={colors.muted} />}
      trailing={() =>
        props.value() && <FieldButton icon="x" label={t("ui-search-clear")} onClick={() => props.onChange("")} />
      }
    />
  );
}

export type SearchProps = Pick<FieldProps, "label" | "placeholder" | "value" | "onChange" | "onSubmit">;

/** The sidebar’s search, which Ctrl+F goes to. */
export function Search({ label, placeholder, value, onChange, onSubmit }: SearchProps) {
  onKey((key) => {
    if (!dialogOpen() && key.ctrl && !key.shift && shortcutKey(key) === "f") focusSearch(true);
  });
  return (
    <view class="shrink-0 mb-[11px]">
      <SearchField
        id={search}
        label={label}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        onSubmit={() => {
          focusSearch(false);
          onSubmit?.();
        }}
        onCancel={() => {
          onChange("");
          focusSearch(false);
        }}
      />
    </view>
  );
}
