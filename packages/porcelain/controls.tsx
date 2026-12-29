import {
  after,
  batch,
  motion,
  createMemo,
  createSignal,
  onCleanup,
  symbol,
  type Accessor,
  type Child,
  type Color,
  type Style,
} from "@lantharos/adler";
import { enter } from "./motion.ts";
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

export function IconButton(props: Action & { disabled?: Flag; keepFocus?: boolean; size?: number }) {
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
      class="group w-[33px] h-[33px] shrink-0 items-center justify-center rounded-[10px]"
      style={() => ({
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
      <view style={() => ({ groupPressed: !disabled() && motion() === "full" ? { scale: 0.84 } : undefined })}>
        <Icon name={props.icon} size={props.size ?? 18} />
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

export function NavItem(
  props: Action & { quiet?: boolean; detail?: string; trailing?: Child; plate?: Color; spacing?: [number, number] },
) {
  const selected = createMemo(() => active(props.selected));
  const [top, bottom] = props.spacing ?? [0, 0];
  const style = (): Style => ({
    height: (props.detail ? 48 : props.quiet ? 31 : 36) + top + bottom,
    padding: props.plate ? [top, 8, bottom, 8] : [0, 13, 0, 13],
    background: !props.plate && selected() ? colors.selected : undefined,
    hover: props.plate || selected() ? undefined : { background: colors.hover },
    pressed: props.plate ? undefined : { background: colors.selected },
  });
  return (
    <view
      class="group items-center shrink-0 gap-[11px] rounded-[11px]"
      style={style}
      onClick={() =>
        batch(() => {
          focusSearch(false);
          showSidebar(false);
          props.onClick();
        })
      }
      accessibility={() => ({ role: "button", label: props.label, checked: selected() })}
    >
      {props.plate &&
        (() =>
          selected() ? (
            <view
              class="absolute rounded-[11px] bg-selected"
              style={{ inset: [top, 0, bottom, 0], layoutId: motion() === "full" ? "sidebar-selection" : undefined }}
            />
          ) : (
            <view
              class="absolute rounded-[11px]"
              style={{
                inset: [top, 0, bottom, 0],
                groupHover: { background: colors.hover },
                groupPressed: { background: colors.selected },
              }}
            />
          ))}
      {props.plate ? (
        <view
          class="items-center justify-center size-6 rounded-[7px] shrink-0"
          style={() => ({ background: props.plate, groupPressed: motion() === "full" ? { scale: 0.88 } : undefined })}
        >
          <Icon name={props.icon} size={14} color="#ffffff" />
        </view>
      ) : (
        <Icon name={props.icon} size={props.quiet ? 15 : 17} color={props.quiet ? colors.muted : colors.text} />
      )}
      {props.detail ? (
        <view class="grow min-w-0 flex-col gap-0.5">
          <view class="text-sm font-medium truncate">{props.label}</view>
          <view class="text-[12px] text-muted truncate">{props.detail}</view>
        </view>
      ) : (
        <view
          class="min-w-0 truncate"
          style={() => ({
            fontSize: props.quiet || props.plate ? 14 : 14.75,
            fontWeight: selected() ? 600 : 500,
          })}
        >
          {props.label}
        </view>
      )}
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
        hover: { opacity: 0.9 },
        pressed: { opacity: 0.82 },
      })}
      onClick={() => props.onChange(!checked())}
      accessibility={() => ({ role: "switch", label: props.label, checked: checked() })}
    >
      <view
        class="size-6 rounded-full"
        style={() => ({
          x: checked() ? 22 : 0,
          groupPressed: motion() === "full" ? { scale: 0.84 } : undefined,
          settle: "arrive",
          settleDuration: 270,
          boxShadow: { y: 1, blur: 3, color: "#00000028" },
          background: checked() ? colors.accentText : "#ffffff",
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
