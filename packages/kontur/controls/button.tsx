import type { Accessor, AdlerNode, Color, Style } from "@lantharos/adler";
import { primaryAction } from "../overlay/stack.ts";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { squeeze } from "../theme/motion.ts";
import { Icon } from "./icon.tsx";
import { Spinner } from "./spinner.tsx";

interface ButtonProps {
  label: string;
  icon?: string;
  onClick: () => void;
  /** The one action a page or dialog is about. In a dialog, Enter presses it. */
  primary?: boolean;
  destructive?: boolean;
  disabled?: Flag;
  busy?: Flag;
  /** Fills the button from 0 to 1 while its work runs. Return `null` when nothing is running. */
  progress?: Accessor<number | null>;
}

function look(primary?: boolean, destructive?: boolean): { fill: Color; ink: Color; hover: Style } {
  if (primary)
    return destructive
      ? { fill: colors.dangerFill, ink: "#ffffff", hover: { opacity: 0.9 } }
      : { fill: colors.accent, ink: colors.accentText, hover: { opacity: 0.9 } };
  return {
    fill: colors.control,
    ink: destructive ? colors.danger : colors.text,
    hover: { background: colors.controlHover },
  };
}

export function Button(props: ButtonProps) {
  const running = () => props.progress?.() ?? null;
  const disabled = () => active(props.disabled) || active(props.busy) || running() !== null;
  const { fill, ink, hover } = look(props.primary, props.destructive);
  const button = (
    <view
      class="shrink-0 h-9 items-center justify-center rounded-full px-4 gap-2"
      style={() => ({
        background: running() === null ? fill : colors.control,
        color: running() === null ? ink : colors.text,
        opacity: active(props.disabled) ? 0.48 : 1,
        hover: disabled() ? undefined : hover,
        pressed: disabled() ? undefined : squeeze(),
      })}
      accessibility={() => ({ role: "button", label: props.label, disabled: disabled() })}
      onClick={() => {
        if (!disabled()) props.onClick();
      }}
    >
      {() =>
        running() !== null && (
          <view class="absolute inset-0 rounded-full overflow-hidden">
            <view
              class="h-full"
              style={() => ({ background: colors.controlHover, width: `${Math.min(1, running() ?? 0) * 100}%` })}
            />
          </view>
        )
      }
      {() =>
        active(props.busy) ? <Spinner color={ink} /> : props.icon && <Icon name={props.icon} size={15} color={ink} />
      }
      <view class="font-semibold text-body">{props.label}</view>
    </view>
  ) as AdlerNode;
  if (props.primary) primaryAction(button, () => !disabled() && props.onClick());
  return button;
}
