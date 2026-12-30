import { Icon } from "../controls/icon.tsx";
import { colors } from "../theme/colors.ts";
import { enter, press } from "../theme/motion.ts";

/** A small button at the end of a field. */
export function FieldButton({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <view
      class="shrink-0 size-6 items-center justify-center rounded-full hover:bg-hover"
      style={() => ({ margin: [0, -8, 0, 0], ...enter(0, 0, 0.82, 145), pressed: press() })}
      accessibility={{ role: "button", label }}
      onClick={onClick}
    >
      <Icon name={icon} size={14} color={colors.muted} />
    </view>
  );
}
