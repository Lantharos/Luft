import type { Accessor, Child } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { createChoice, type SelectProps } from "../controls/select.tsx";
import { Slider, type SliderProps } from "../controls/slider.tsx";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { squeeze } from "../theme/motion.ts";
import { NavTile, reacts } from "./tile.tsx";

function Medallion({ icon, lit }: { icon: string; lit?: Accessor<boolean> }) {
  return (
    <view
      class="size-[34px] shrink-0 items-center justify-center rounded-full"
      style={() => ({ background: lit?.() ? colors.accent : colors.control })}
    >
      <Icon name={icon} size={17} color={() => (lit?.() ? colors.accentText : colors.text)} />
    </view>
  );
}

interface ToggleTileProps {
  label: string;
  icon: string;
  /** For what the label can’t say. Most tiles need none. */
  detail?: string;
  checked: Accessor<boolean>;
  onChange: (checked: boolean) => void;
  disabled?: Flag;
  /** A control that only matters while this is on, such as how long to wait. */
  extra?: () => Child;
}

/** Turns one thing on or off. The whole tile is the switch, and its icon lights up while it’s on. */
export function ToggleTile({ label, icon, detail, checked, onChange, disabled, extra }: ToggleTileProps) {
  const off = () => active(disabled);
  return (
    <view
      class="grow items-center gap-3 px-3.5 py-2 rounded-group bg-raised"
      style={() => ({ minHeight: 60, ...reacts(off()) })}
      accessibility={() => ({ role: "switch", label, checked: checked(), disabled: off() })}
      onClick={() => !off() && onChange(!checked())}
    >
      <Medallion icon={icon} lit={checked} />
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-body font-medium">{label}</view>
        {detail && <view class="text-caption text-muted">{detail}</view>}
      </view>
      {() =>
        checked() &&
        extra && (
          <view focusable={false} onClick={() => {}}>
            {extra()}
          </view>
        )
      }
    </view>
  );
}

/** One of several choices, by name. */
export function SelectTile<T extends string | number | boolean>({ icon, ...props }: SelectProps<T> & { icon: string }) {
  const { shown, press, menu } = createChoice(props);
  return (
    <NavTile
      label={props.label}
      value={shown}
      leading={<Medallion icon={icon} />}
      trailing={
        <view>
          <Icon name="chevrons-up-down" size={14} color={colors.muted} />
          {menu}
        </view>
      }
      disabled={props.disabled}
      onClick={press}
    />
  );
}

interface SliderTileProps extends SliderProps {
  leading?: Child;
  trailing?: Child;
  /** Icons for either end. */
  ends?: readonly [low: string, high: string];
}

/** An amount to set by feel, with room for the slider. */
export function SliderTile({ leading, trailing, ends, ...slider }: SliderTileProps) {
  const end = (icon: string) => <Icon name={icon} size={16} color={colors.muted} />;
  return (
    <view class="grow flex-col justify-center gap-1 px-4 pt-3 pb-2 rounded-group bg-raised">
      <view class="items-center gap-2.5" style={{ minHeight: 20 }}>
        {leading}
        <view class="grow min-w-0 text-body font-medium truncate">{slider.label}</view>
        {slider.format && (
          <view class="text-body text-muted tabular-nums">{() => slider.format!(slider.current())}</view>
        )}
        {trailing}
      </view>
      <view class="items-center gap-3">
        {ends && end(ends[0])}
        <Slider {...slider} />
        {ends && end(ends[1])}
      </view>
    </view>
  );
}

interface PictureTileProps<T> extends Omit<SelectProps<T>, "leading"> {
  /** Leaves the name out where a heading says it already. */
  untitled?: boolean;
  picture: (value: T, selected: Accessor<boolean>) => Child;
}

/** A few choices best told apart by a small drawing. */
export function PictureTile<T extends string | number | boolean>(props: PictureTileProps<T>) {
  const { label, untitled, current, options, choose, picture, disabled } = props;
  return (
    <view
      class="grow flex-col rounded-group bg-raised p-1.5 gap-1"
      style={() => ({ opacity: active(disabled) ? 0.5 : 1 })}
    >
      {!untitled && <view class="text-body font-medium truncate px-2.5 pt-2 pb-1">{label}</view>}
      <view class="grow gap-1" focusGroup accessibility={{ role: "group", label }}>
        {options.map(([value, name]) => {
          const selected = () => current() === value;
          return (
            <view
              class="grow w-0 min-w-0 flex-col items-center gap-2 rounded-row pt-3 pb-2.5 px-1"
              style={() => ({
                background: selected() ? colors.pressed : undefined,
                hover: selected() ? undefined : { background: colors.hover },
                pressed: squeeze(),
              })}
              accessibility={() => ({ role: "radio", label: name, checked: selected(), disabled: active(disabled) })}
              onClick={() => !active(disabled) && !selected() && choose(value)}
            >
              <view class="grow items-center justify-center">{picture(value, selected)}</view>
              <view
                class="text-caption font-medium truncate"
                style={() => ({ maxWidth: "100%", color: selected() ? colors.accent : colors.muted })}
              >
                {name}
              </view>
            </view>
          );
        })}
      </view>
    </view>
  );
}
