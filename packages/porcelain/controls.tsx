import {
  after,
  batch,
  highContrast,
  tone,
  motion,
  createMemo,
  createSignal,
  onCleanup,
  symbol,
  type Accessor,
  type Child,
  type Color,
} from "@lantharos/adler";
import { enter, press, squeeze } from "./motion.ts";
import { focusSearch, showSidebar } from "./input/focus.ts";
import { colors } from "./colors.ts";

declare const mochi: { names: Record<string, string>; sources: Record<string, string> };

const icons = mochi;

type Flag = boolean | Accessor<boolean>;
const active = (flag?: Flag) => (typeof flag === "function" ? flag() : !!flag);

export function Icon(props: { name: string; size?: number; color?: Color | Accessor<Color>; groupHoverColor?: Color }) {
  const size = props.size ?? 17;
  const name = icons.names[props.name] ?? props.name;
  const color = props.color;
  const dimensions = {
    width: size,
    height: size,
    shrink: 0,
    groupHover: props.groupHoverColor ? { tint: props.groupHoverColor } : undefined,
  };
  return (
    <image
      src={icons.sources[name] ?? symbol(name)}
      fit="contain"
      style={
        typeof color === "function"
          ? () => ({ ...dimensions, tint: color() })
          : { ...dimensions, tint: color ?? colors.text }
      }
    />
  );
}

interface Action {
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
        group: !disabled(),
        background: active(props.selected) ? colors.pressed : undefined,
        boxShadow: active(props.selected) ? { y: 1, blur: 3, color: "#00000022" } : undefined,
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
          color={
            props.toolbar ? () => (active(props.selected) || highContrast() ? colors.text : colors.muted) : colors.text
          }
          groupHoverColor={props.toolbar ? colors.text : undefined}
        />
      </view>
      {() =>
        visible() && (
          <popup
            grab={false}
            side="bottom"
            gap={7}
            style={enter(0, -3, 0.98, 150)}
            class="rounded-[10px] px-3 py-2 text-[13px] bg-toolbar text-text"
          >
            {props.label}
          </popup>
        )
      }
    </view>
  );
}

interface NavProps extends Action {
  leading?: Child;
  detail?: string;
  meter?: { fraction: number; label: string };
  trailing?: Child;
  plate?: Color;
  tint?: Color;
  groupStart?: boolean;
}

export function SidebarItem(props: NavProps) {
  return <NavItem {...props} sidebar />;
}

export function NavItem(props: NavProps & { sidebar?: boolean; quiet?: boolean }) {
  const selected = createMemo(() => active(props.selected));
  const top = props.groupStart ? 12 : props.sidebar ? 1 : 0;
  const inset: [number, number, number, number] = [top, 0, 0, 0];
  return (
    <view
      class="group items-center shrink-0 gap-[11px]"
      style={{ height: (props.detail || props.meter ? 48 : props.quiet ? 31 : 36) + top, padding: [top, 8, 0, 8] }}
      onClick={() =>
        batch(() => {
          focusSearch(false);
          if (props.sidebar) showSidebar(false);
          props.onClick();
        })
      }
      accessibility={() => ({ role: "button", label: props.label, checked: selected() })}
    >
      <view
        class="absolute rounded-[11px]"
        style={() => ({
          inset,
          background: selected() ? colors.selected : undefined,
          layoutId: props.sidebar && selected() && motion() === "full" ? "sidebar-selection" : undefined,
          groupHover: selected() ? undefined : { background: colors.hover },
          groupPressed: { background: colors.selected },
        })}
      />
      <view
        class="items-center justify-center size-6 rounded-[7px] shrink-0"
        style={() => ({ background: props.plate, groupPressed: press(0.88) })}
      >
        {() =>
          props.leading ?? (
            <Icon
              name={props.icon}
              size={props.plate ? 14 : props.quiet ? 15 : 18}
              color={
                props.plate
                  ? "#ffffff"
                  : (props.tint ??
                    (props.quiet ? colors.muted : props.sidebar && selected() ? colors.accent : colors.text))
              }
            />
          )
        }
      </view>
      <view class="min-w-0 grow flex-col gap-0.5">
        <view class="text-sm truncate" style={() => ({ fontWeight: selected() ? 600 : 500 })}>
          {props.label}
        </view>
        {props.detail && <view class="text-[12px] text-muted truncate">{props.detail}</view>}
        {props.meter && (
          <view
            class="h-1 mt-1 mr-2 bg-selected rounded-full"
            accessibility={{ role: "label", label: props.meter.label }}
          >
            <view
              class="rounded-full"
              style={{ width: `${Math.min(1, Math.max(0, props.meter.fraction)) * 100}%`, background: colors.accent }}
            />
          </view>
        )}
      </view>
      {props.trailing}
    </view>
  );
}

export function Switch(props: { checked: Flag; label: string; onChange: (value: boolean) => void }) {
  const checked = () => active(props.checked);
  return (
    <view
      class="w-[52px] h-[30px] p-[3px] rounded-full shrink-0 group"
      style={() => ({
        background: checked() ? colors.accent : colors.selected,
        justify: motion() !== "full" && checked() ? "end" : "start",
        hover: { opacity: 0.9 },
        pressed: { opacity: 0.82 },
      })}
      onClick={() => props.onChange(!checked())}
      accessibility={() => ({ role: "switch", label: props.label, checked: checked() })}
    >
      <view
        class="size-6 rounded-full"
        style={() => ({
          x: motion() === "full" && checked() ? 22 : 0,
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

let segmentNumber = 0;

export function Segmented<T extends string | number | boolean>({
  label,
  current,
  options,
  icons,
  choose,
}: {
  label: string;
  current: Accessor<T>;
  options: readonly (readonly [T, string])[];
  icons?: (value: T) => string;
  choose: (value: T) => void;
}) {
  const selected = createMemo(current);
  const selection = "segment-" + ++segmentNumber;
  return (
    <view
      class="rounded-full overflow-hidden bg-recess p-[3px] gap-0.5 items-center"
      accessibility={{ role: "group", label }}
    >
      {options.map(([value, title]) => {
        const active = () => selected() === value;
        return (
          <view
            class="group h-[31px] items-center justify-center rounded-full"
            accessibility={() => ({ role: "button", label: title, checked: active() })}
            style={() => ({
              minWidth: icons ? 33 : options.length <= 3 ? 81 : 58,
              padding: icons ? undefined : [0, 12, 0, 12],
              pressed: { ...squeeze(), background: colors.selected },
              hover: active() ? undefined : { background: colors.hover },
            })}
            onClick={() => {
              if (!active()) choose(value);
            }}
          >
            {() =>
              active() && (
                <view
                  class="absolute inset-0 rounded-full"
                  style={() => ({
                    background: highContrast() ? colors.accent : tone(colors.accent) + "2b",
                    layoutId: motion() === "full" ? selection : undefined,
                    boxShadow: { y: 1, blur: 4, color: "#00000022" },
                  })}
                />
              )
            }
            {icons ? (
              () => (
                <Icon
                  name={icons(value)}
                  size={16}
                  color={active() ? (highContrast() ? colors.accentText : colors.text) : colors.muted}
                  groupHoverColor={active() ? undefined : colors.text}
                />
              )
            ) : (
              <view
                class="text-sm font-medium"
                style={() => ({
                  color: active() ? (highContrast() ? colors.accentText : colors.accent) : colors.muted,
                })}
              >
                {title}
              </view>
            )}
          </view>
        );
      })}
    </view>
  );
}
