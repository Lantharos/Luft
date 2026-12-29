import {
  after,
  batch,
  createEffect,
  displaysOn,
  every,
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
import { enter } from "./motion.ts";
import { focusSearch, showSidebar } from "./input/focus.ts";
import { colors } from "./colors.ts";

declare const mochi: { names: Record<string, string>; sources: Record<string, string> };

const icons = mochi;

type Flag = boolean | Accessor<boolean>;
const active = (flag?: Flag) => (typeof flag === "function" ? flag() : !!flag);

export function Icon(props: { name: string; size?: number; color?: Color }) {
  const size = props.size ?? 17;
  const name = icons.names[props.name] ?? props.name;
  return (
    <image
      src={icons.sources[name] ?? symbol(name)}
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

type Progress = Accessor<number | null | undefined>;

function IconProgress({ value }: { value: Progress }) {
  const [end, flip] = createSignal(false);
  const indeterminate = createMemo(() => value() === null);
  createEffect(() => {
    if (indeterminate() && displaysOn() && motion() === "full") {
      onCleanup(every(550, () => flip((at) => !at)));
    }
  });
  return (
    <view
      class="absolute w-[21px] h-[3px] overflow-hidden rounded-full bg-selected"
      style={{ inset: [27, null, null, 6] }}
    >
      <view
        class="absolute h-[3px] rounded-full"
        style={() => ({
          background: colors.accent,
          width: indeterminate() ? 8 : 21,
          x: indeterminate() ? (end() ? 13 : 0) : Math.max(3, 21 * (value() ?? 0)) - 21,
          settle: motion() === "full" ? "smooth" : undefined,
          settleDuration: indeterminate() ? 530 : 160,
        })}
      />
    </view>
  );
}

export function IconButton(
  props: Action & { disabled?: Flag; keepFocus?: boolean; size?: number; progress?: Progress },
) {
  const disabled = () => active(props.disabled);
  const [visible, show] = createSignal(false);
  const progress = props.progress;
  const progressing = progress && createMemo(() => progress() !== undefined);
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
      <view
        style={() => ({
          y: progressing && progressing() ? -2 : 0,
          groupPressed: !disabled() && motion() === "full" ? { scale: 0.84 } : undefined,
        })}
      >
        <Icon name={props.icon} size={props.size ?? 18} />
      </view>
      {progress && progressing && (() => progressing() && <IconProgress value={progress} />)}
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
  detail?: string;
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
      style={{ height: (props.detail ? 48 : props.quiet ? 31 : 36) + top, padding: [top, 8, 0, 8] }}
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
        style={() => ({ background: props.plate, groupPressed: motion() === "full" ? { scale: 0.88 } : undefined })}
      >
        {() => (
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
        )}
      </view>
      <view class="min-w-0 grow flex-col gap-0.5">
        <view class="text-sm truncate" style={() => ({ fontWeight: selected() ? 600 : 500 })}>
          {props.label}
        </view>
        {props.detail && <view class="text-[12px] text-muted truncate">{props.detail}</view>}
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

let segmentNumber = 0;

export function Segmented<T extends string | number | boolean>({
  label,
  current,
  options,
  choose,
}: {
  label: string;
  current: Accessor<T>;
  options: readonly (readonly [T, string])[];
  choose: (value: T) => void;
}) {
  const selected = createMemo(current);
  const selection = "segment-" + ++segmentNumber;
  return (
    <view class="rounded-full bg-recess p-[3px] gap-0.5 items-center" accessibility={{ role: "group", label }}>
      {options.map(([value, title]) => {
        const active = () => selected() === value;
        return (
          <view
            class="h-[31px] px-3 items-center justify-center rounded-full"
            accessibility={() => ({ role: "button", label: title, checked: active() })}
            style={() => ({
              minWidth: options.length <= 3 ? 81 : 58,
              pressed: { background: colors.selected },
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
            <view
              class="text-sm font-medium"
              style={() => ({ color: active() ? (highContrast() ? colors.accentText : colors.accent) : colors.muted })}
            >
              {title}
            </view>
          </view>
        );
      })}
    </view>
  );
}
