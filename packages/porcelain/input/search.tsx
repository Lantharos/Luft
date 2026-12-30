import { onKey, type Accessor } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { dialogOpen } from "../overlay/stack.ts";
import { colors } from "../theme/colors.ts";
import { t } from "../theme/locale.ts";
import { enter, press } from "../theme/motion.ts";
import { focusSearch, search } from "./focus.ts";
import { TextField } from "./field.tsx";

export interface SearchProps {
  placeholder: string;
  onSubmit?: () => void;
  value: Accessor<string>;
  onChange: (value: string) => void;
}

export function Search(props: SearchProps) {
  onKey((key) => {
    if (!dialogOpen() && key.ctrl && !key.shift && key.key.toLowerCase() === "f") focusSearch(true);
  });
  const clear = () => {
    props.onChange("");
    focusSearch(false);
  };
  return (
    <view class="shrink-0 mb-[11px]">
      <TextField
        id={search}
        label={props.placeholder}
        value={props.value}
        onChange={props.onChange}
        onSubmit={() => {
          focusSearch(false);
          props.onSubmit?.();
        }}
        onCancel={clear}
        leading={<Icon name="search" color={colors.muted} />}
        trailing={() =>
          props.value() && (
            <view
              class="items-center justify-center w-5 h-5 rounded-full hover:bg-hover"
              style={() => ({ ...enter(0, 0, 0.82, 145), pressed: press() })}
              accessibility={{ role: "button", label: t("ui-dialog-close") }}
              onClick={clear}
            >
              <Icon name="x" size={13} color={colors.muted} />
            </view>
          )
        }
      />
    </view>
  );
}
