import { after, createSignal, onCleanup, symbol, type Accessor, type Child, type Color, type Style } from "@lantharos/adler";
import { focusSearch, showSidebar } from "./input/focus.ts";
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

export function IconButton(props: Action & { disabled?: Flag; keepFocus?: boolean }) {
  const disabled = () => active(props.disabled);
  const [visible, show] = createSignal(false);
  let cancel: (() => void) | undefined;
  function hover(inside: boolean) {
    cancel?.();
    show(false);
    if (inside) cancel = after(600, () => show(true));
  }
  onCleanup(() => cancel?.());
  return (
    <view
      class="w-[33px] h-[33px] shrink-0 items-center justify-center rounded-[10px]"
      style={() => ({
        background: active(props.selected) ? colors.pressed : undefined,
        boxShadow: active(props.selected) ? { y: 1, blur: 3, color: "#00000022" } : undefined,
        hover: disabled() ? undefined : { background: colors.hover },
        pressed: { background: colors.selected },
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
      <Icon name={props.icon} size={18} />
      {() =>
        visible() && (
          <popup grab={false} side="bottom" gap={7} class="rounded-[10px] px-3 py-2 text-[13px] bg-toolbar text-text">
            {props.label}
          </popup>
        )
      }
    </view>
  );
}

export function NavItem(props: Action & { quiet?: boolean; plate?: boolean }) {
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
        showSidebar(false);
        props.onClick();
      }}
      accessibility={{ role: "button", label: props.label }}
    >
      {props.plate ? (
        <view class="items-center justify-center size-[22px] rounded-[7px] bg-selected">
          <Icon name={props.icon} size={15} />
        </view>
      ) : (
        <Icon name={props.icon} size={props.quiet ? 15 : 17} color={props.quiet ? colors.muted : colors.text} />
      )}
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

export function ToolbarGroup(props: { children: Child }) {
  return (
    <view
      class="items-center shrink-0 rounded-[13px] p-0.5 bg-toolbar"
      style={{
        boxShadow: { y: 1, blur: 3, color: { light: "#00000013", dark: "#0000002a" } },
        borderWidth: 1,
        borderColor: colors.edge,
      }}
    >
      {props.children}
    </view>
  );
}
