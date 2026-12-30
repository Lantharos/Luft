import { motion } from "@lantharos/adler";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { press } from "../theme/motion.ts";

export function Switch(props: {
  checked: Flag;
  label: string;
  disabled?: Flag;
  focusable?: boolean;
  onChange: (value: boolean) => void;
}) {
  const checked = () => active(props.checked);
  const disabled = () => active(props.disabled);
  return (
    <view
      focusable={props.focusable}
      class="w-[46px] h-7 p-[3px] rounded-full shrink-0 group"
      style={() => ({
        background: checked() ? colors.accent : colors.selected,
        justify: motion() !== "full" && checked() ? "end" : "start",
        opacity: disabled() ? 0.5 : 1,
        hover: disabled() ? undefined : { opacity: 0.9 },
        pressed: disabled() ? undefined : { opacity: 0.82 },
      })}
      onClick={() => {
        if (!disabled()) props.onChange(!checked());
      }}
      accessibility={() => ({ role: "switch", label: props.label, checked: checked(), disabled: disabled() })}
    >
      <view
        class="size-[22px] rounded-full"
        style={() => ({
          x: motion() === "full" && checked() ? 18 : 0,
          groupPressed: press(),
          settle: motion() === "full" ? "arrive" : "follow",
          settleDuration: motion() === "full" ? 290 : 0,
          boxShadow: { y: 1, blur: 3, color: "#00000028" },
          background: checked() ? colors.accentText : "#ffffff",
        })}
      />
    </view>
  );
}
