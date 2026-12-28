import { symbol, type Accessor, type Color, type Style } from "@lantharos/adler";
import { focusSearch } from "./focus.ts";
import { colors } from "./colors.ts";

declare const mochi: { names: Record<string, string>; paths: Record<string, string> };

const icons = mochi;

type Flag = boolean | Accessor<boolean>;
const active = (flag?: Flag) => (typeof flag === "function" ? flag() : !!flag);

export function Icon(props: { name: string; size?: number; color?: Color }) {
  const size = props.size ?? 17;
  const name = icons.names[props.name] ?? props.name;
  return (
    <image
      src={icons.paths[name] ?? symbol(name)}
      fit="contain"
      tint={props.color ?? colors.text}
      style={{ width: size, height: size, shrink: 0 }}
    />
  );
}

interface Action {
  icon: string;
  label: string;
  onClick: () => void;
  selected?: Flag;
}

export function IconButton(props: Action & { disabled?: Flag }) {
  const disabled = () => active(props.disabled);
  return (
    <view
      class="w-[33px] h-[33px] shrink-0 items-center justify-center rounded-[10px]"
      style={() => ({
        background: active(props.selected) ? colors.selected : undefined,
        hover: disabled() ? undefined : { background: colors.hover },
        pressed: { background: colors.selected },
        opacity: disabled() ? 0.35 : 1,
      })}
      accessibility={() => ({ role: "button", label: props.label, disabled: disabled() })}
      onClick={() => {
        if (!disabled()) {
          focusSearch(false);
          props.onClick();
        }
      }}
    >
      <Icon name={props.icon} size={18} />
    </view>
  );
}

export function NavItem(props: Action & { quiet?: boolean }) {
  const style = (): Style => ({
    height: props.quiet ? 31 : 35,
    background: active(props.selected) ? colors.selected : undefined,
    hover: { background: active(props.selected) ? colors.selected : colors.hover },
    pressed: { background: colors.selected },
  });
  return (
    <view
      class="items-center shrink-0 px-[13px] gap-[13px] rounded-[11px]"
      style={style}
      onClick={() => {
        focusSearch(false);
        props.onClick();
      }}
      accessibility={{ role: "button", label: props.label }}
    >
      <Icon name={props.icon} size={props.quiet ? 15 : 17} color={props.quiet ? colors.muted : colors.text} />
      <view
        class="min-w-0 truncate"
        style={() => ({
          fontSize: props.quiet ? 14 : 14.75,
          fontWeight: active(props.selected) ? 600 : 500,
        })}
      >
        {props.label}
      </view>
    </view>
  );
}

export function Switch(props: { checked: Flag; label: string; onChange: (value: boolean) => void }) {
  const checked = () => active(props.checked);
  return (
    <view
      class="w-[40px] h-[24px] p-[3px] rounded-full shrink-0"
      style={() => ({ background: checked() ? colors.accent : colors.selected })}
      onClick={() => props.onChange(!checked())}
      accessibility={() => ({ role: "switch", label: props.label, checked: checked() })}
    >
      <view
        class="w-[18px] h-[18px] rounded-full ease-follow"
        style={() => ({
          x: checked() ? 16 : 0,
          background: checked() ? { light: "#ffffff", dark: "#30241b" } : colors.text,
        })}
      />
    </view>
  );
}
