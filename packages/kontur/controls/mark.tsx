import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { enter, press } from "../theme/motion.ts";
import { Icon } from "./icon.tsx";

/** The box or circle that shows whether something is chosen. */
export function Mark({ checked, round }: { checked: Flag; round?: boolean }) {
  return (
    <view
      class="size-5 shrink-0 items-center justify-center"
      style={() => ({
        radius: round ? 10 : 6,
        background: active(checked) ? colors.accent : colors.selected,
        groupPressed: press(),
      })}
    >
      {() =>
        active(checked) &&
        (round ? (
          <view class="size-2 rounded-full" style={{ ...enter(0, 0, 0.4, 160), background: colors.accentText }} />
        ) : (
          <view style={enter(0, 0, 0.4, 160)}>
            <Icon name="check" size={13} color={colors.accentText} />
          </view>
        ))
      }
    </view>
  );
}
