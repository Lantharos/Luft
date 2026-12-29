import { onKey, type Accessor } from "@lantharos/adler";
import { enter } from "../motion.ts";
import { Icon } from "../controls.tsx";
import { colors } from "../colors.ts";
import { t } from "../locale.ts";
import { dialogOpen, search, focusSearch } from "./focus.ts";
import { TextField } from "./field.tsx";

interface SearchProps {
  placeholder: string;
  gap?: number;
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
    <view class="shrink-0" style={{ margin: [0, 0, props.gap ?? 12, 0] }}>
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
              style={{ ...enter(0, 0, 0.82, 145), pressed: { scale: 0.87 } }}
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
