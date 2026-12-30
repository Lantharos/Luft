import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { Mark } from "./mark.tsx";

/** Something to agree to or leave out, such as in a dialog. In a group of settings, use a `SwitchRow`. */
export function Checkbox(props: { label: string; checked: Flag; disabled?: Flag; onChange: (value: boolean) => void }) {
  const checked = () => active(props.checked);
  const disabled = () => active(props.disabled);
  return (
    <view
      class="min-h-8 items-center gap-2.5 rounded-small"
      style={() => ({ group: !disabled(), opacity: disabled() ? 0.5 : 1 })}
      accessibility={() => ({ role: "checkbox", label: props.label, checked: checked(), disabled: disabled() })}
      onClick={() => {
        if (!disabled()) props.onChange(!checked());
      }}
    >
      <Mark checked={checked} />
      <view class="min-w-0 text-body" style={{ color: colors.text }}>
        {props.label}
      </view>
    </view>
  );
}
