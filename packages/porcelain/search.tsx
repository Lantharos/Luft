import { onKey, type Accessor } from "@lantharos/adler";
import { Icon } from "./controls.tsx";
import { colors } from "./colors.ts";
import { t } from "./locale.ts";
import { searchFocused, focusSearch } from "./focus.ts";

interface SearchProps {
  placeholder: string;
  value: Accessor<string>;
  onChange: (value: string) => void;
}

export function Search(props: SearchProps) {
  onKey((key) => {
    if (key.ctrl && key.key.toLowerCase() === "f") focusSearch(true);
    if (!searchFocused() || key.ctrl || key.alt || key.logo) return;
    if (key.key === "Escape") {
      props.onChange("");
      focusSearch(false);
    } else if (key.key === "Return") focusSearch(false);
    else if (key.key === "BackSpace") props.onChange(Array.from(props.value()).slice(0, -1).join(""));
    else if (key.text) props.onChange(props.value() + key.text);
  });
  return (
    <view
      class="h-[39px] px-3 gap-2 shrink-0 rounded-full items-center mb-[10px] bg-field"
      style={() => ({ borderWidth: 1.5, borderColor: searchFocused() ? colors.accent : "#00000000" })}
      onClick={() => focusSearch(true)}
      accessibility={{ role: "button", label: props.placeholder }}
    >
      <Icon name="search" color={colors.muted} />
      <view class="grow min-w-0 items-center overflow-hidden">
        <view
          class="text-[14px] font-medium truncate min-w-0"
          style={() => ({
            color: props.value() ? colors.text : colors.muted,
          })}
        >
          {() => props.value() || (searchFocused() ? "" : props.placeholder)}
        </view>
        {() => searchFocused() && <view class="w-[1.5px] h-4 bg-text" />}
      </view>
      {() =>
        props.value() && (
          <view
            class="items-center justify-center w-5 h-5 rounded-full hover:bg-hover"
            accessibility={{ role: "button", label: t("ui-dialog-close") }}
            onClick={() => {
              props.onChange("");
              focusSearch(false);
            }}
          >
            <Icon name="x" size={13} color={colors.muted} />
          </view>
        )
      }
    </view>
  );
}
