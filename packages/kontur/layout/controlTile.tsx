import type { Accessor, Child } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { createChoice, type SelectProps } from "../controls/select.tsx";
import { Slider, type SliderProps } from "../controls/slider.tsx";
import { createTooltip } from "../overlay/tooltip.tsx";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { squeeze } from "../theme/motion.ts";
import { NavTile, Pictured, reacts } from "./tile.tsx";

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

export interface ToggleTileProps {
  label: string;
  icon: string;
  /** For what the label can’t say. Most tiles need none. */
  detail?: Child;
  /** What’s good to know but not needed, shown under the pointer. */
  hint?: string;
  checked: Accessor<boolean>;
  onChange: (checked: boolean) => void;
  disabled?: Flag;
  /** A control that only matters while this is on, such as how long to wait. */
  extra?: () => Child;
  /** A button of its own, whether this is on or not. */
  action?: Child;
  /** A drawing of what this changes. */
  picture?: Child;
  /** Puts the name under the icon, for a few that belong side by side. */
  tall?: boolean;
}

/** Turns one thing on or off. The whole tile is the switch, and its icon lights up while it’s on. */
export function ToggleTile(props: ToggleTileProps) {
  const { label, icon, detail, hint, checked, onChange, disabled, extra, action, picture, tall } = props;
  const off = () => active(disabled);
  const { hover, tooltip } = createTooltip(hint ?? "");
  const medallion = <Medallion icon={icon} lit={checked} />;
  const name = (
    <view class="min-w-0 flex-col gap-0.5" style={{ grow: tall ? 0 : 1 }}>
      <view class="text-body font-medium">{label}</view>
      {detail && <view class="text-caption text-muted">{detail}</view>}
    </view>
  );
  const setting = () =>
    checked() &&
    extra && (
      <view class="shrink-0" focusable={false} onClick={() => {}}>
        {extra()}
      </view>
    );
  const line = (
    <view class="items-center gap-3 px-3.5 py-2" style={{ minHeight: 60, grow: picture ? 0 : 1 }}>
      {medallion}
      {name}
      {setting}
      {action}
    </view>
  );
  const column = (
    <view class="grow flex-col justify-between gap-3 p-3.5" style={{ minHeight: 108 }}>
      <view class="items-center justify-between">
        {medallion}
        <view class="items-center">
          {setting}
          {action}
        </view>
      </view>
      {name}
    </view>
  );
  return (
    <view
      class="grow rounded-group bg-raised"
      style={() => reacts(off())}
      accessibility={() => ({ role: "switch", label, checked: checked(), disabled: off() })}
      onHover={hint ? hover : undefined}
      onClick={() => !off() && onChange(!checked())}
    >
      {picture ? <Pictured picture={picture}>{line}</Pictured> : tall ? column : line}
      {tooltip}
    </view>
  );
}

/** One of several choices, by name. */
export function SelectTile<T extends string | number | boolean>({
  icon,
  detail,
  picture,
  ...props
}: SelectProps<T> & { icon: string; detail?: Child; picture?: Child }) {
  const { shown, press, menu } = createChoice(props);
  const only = props.options.length === 1 && props.options[0]![0] === props.current();
  return (
    <NavTile
      label={props.label}
      value={shown}
      detail={detail}
      leading={
        picture ? undefined : props.leading ? () => props.leading!(props.current(), 32) : <Medallion icon={icon} />
      }
      picture={picture}
      trailing={
        !only && (
          <view>
            <Icon name="chevrons-up-down" size={14} color={colors.muted} />
            {menu}
          </view>
        )
      }
      disabled={props.disabled}
      onClick={only ? undefined : press}
    />
  );
}

export interface SliderTileProps extends SliderProps {
  leading?: Child;
  trailing?: Child;
  /** What stands at the start of the slider, such as a mute button. */
  before?: Child;
  after?: Child;
  /** Shows the amount large, where the number itself matters. */
  big?: boolean;
}

/** An amount to set by feel, with room for the slider. */
export function SliderTile({ leading, trailing, before, after, big, ...slider }: SliderTileProps) {
  const amount = () => slider.format!(slider.current());
  return (
    <view class="grow flex-col justify-between gap-1 px-4 pt-3 pb-2 rounded-group bg-raised">
      <view class="items-center gap-2.5" style={{ minHeight: 20 }}>
        {leading}
        <view class="grow min-w-0 text-body font-medium truncate">{slider.label}</view>
        {slider.format && !big && <view class="text-body text-muted tabular-nums">{amount}</view>}
        {trailing}
      </view>
      {big && <view class="text-page font-semibold tabular-nums">{amount}</view>}
      <view class="items-center gap-2">
        {before}
        <Slider {...slider} />
        {after}
      </view>
    </view>
  );
}

interface PictureTileProps<T> extends Omit<SelectProps<T>, "leading"> {
  /** Leaves the name out where a heading says it already. */
  untitled?: boolean;
  /** A button beside the name. */
  action?: Child;
  picture: (value: T, selected: Accessor<boolean>) => Child;
}

/** A few choices best told apart by a small drawing. */
export function PictureTile<T extends string | number | boolean>(props: PictureTileProps<T>) {
  const { label, untitled, action, current, options, choose, picture, disabled } = props;
  return (
    <view
      class="grow flex-col rounded-group bg-raised p-1.5 gap-1"
      style={() => ({ opacity: active(disabled) ? 0.5 : 1 })}
    >
      {!untitled && (
        <view class="items-center">
          <view class="grow min-w-0 text-body font-medium truncate px-2.5 pt-2 pb-1">{label}</view>
          {action}
        </view>
      )}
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
