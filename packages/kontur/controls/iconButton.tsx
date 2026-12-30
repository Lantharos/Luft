import { highContrast } from "@lantharos/adler";
import { focusSearch } from "../input/focus.ts";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { press } from "../theme/motion.ts";
import { createTooltip } from "../overlay/tooltip.tsx";
import { Icon } from "./icon.tsx";

export interface Action {
  icon: string;
  label: string;
  onClick: () => void;
  selected?: Flag;
}

type IconButtonProps = Action & { disabled?: Flag; keepFocus?: boolean; size?: number };

export function ToolbarButton(props: IconButtonProps) {
  return <IconButton {...props} toolbar />;
}

export function IconButton(props: IconButtonProps & { toolbar?: boolean }) {
  const disabled = () => active(props.disabled);
  const { hover, tooltip } = createTooltip(props.label);
  return (
    <view
      class="w-[33px] h-[33px] shrink-0 items-center justify-center rounded-full"
      style={() => ({
        group: !disabled(),
        background: active(props.selected) ? colors.selected : undefined,
        hover: disabled() ? undefined : { background: colors.hover },
        pressed: disabled() ? undefined : { background: colors.selected },
        opacity: disabled() ? 0.35 : 1,
      })}
      accessibility={() => ({ role: "button", label: props.label, disabled: disabled() })}
      onHover={hover}
      onClick={() => {
        hover(false);
        if (!disabled()) {
          if (!props.keepFocus) focusSearch(false);
          props.onClick();
        }
      }}
    >
      <view
        style={() => ({
          groupPressed: disabled() ? undefined : press(),
        })}
      >
        <Icon
          name={props.icon}
          size={props.size ?? 18}
          color={() =>
            active(props.selected) ? colors.accent : props.toolbar && !highContrast() ? colors.muted : colors.text
          }
          groupHoverColor={props.toolbar && !active(props.selected) ? colors.text : undefined}
        />
      </view>
      {tooltip}
    </view>
  );
}
