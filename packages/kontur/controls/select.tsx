import { createSignal, type Accessor } from "@lantharos/adler";
import { Menu, type MenuItem } from "../overlay/menu.tsx";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { t } from "../theme/locale.ts";
import { Icon } from "./icon.tsx";
import { IconButton } from "./iconButton.tsx";

interface SelectProps<T> {
  label: string;
  current: Accessor<T>;
  options: readonly (readonly [T, string])[];
  choose: (value: T) => void;
  disabled?: Flag;
}

export function Select<T extends string | number | boolean>(props: SelectProps<T>) {
  const [open, show] = createSignal(false);
  const shown = () => props.options.find(([value]) => value === props.current())?.[1] ?? t("ui-select-placeholder");
  const disabled = () => active(props.disabled);
  const items = (): MenuItem[] =>
    props.options.map(([value, label]) => ({
      label,
      checked: value === props.current(),
      run: () => {
        if (value !== props.current()) props.choose(value);
      },
    }));
  return (
    <view
      class="shrink-0 h-9 items-center rounded-full gap-2 pl-4 pr-3"
      style={() => ({
        maxWidth: 280,
        background: open() ? colors.controlHover : colors.control,
        opacity: disabled() ? 0.48 : 1,
        hover: disabled() ? undefined : { background: colors.controlHover },
      })}
      accessibility={() => ({ role: "button", label: props.label, value: shown(), disabled: disabled() })}
      onClick={() => {
        if (!disabled()) show(!open());
      }}
    >
      <view class="min-w-0 text-body font-medium truncate">{shown}</view>
      <Icon name="chevrons-up-down" size={13} color={colors.muted} />
      {() => open() && <Menu focusFirst groups={[items()]} side="bottom" align="end" gap={6} onClose={() => show(false)} />}
    </view>
  );
}

export function MenuButton(props: { icon: string; label: string; groups: () => MenuItem[][]; toolbar?: boolean }) {
  const [open, show] = createSignal(false);
  return (
    <view>
      <IconButton
        icon={props.icon}
        label={props.label}
        toolbar={props.toolbar}
        selected={open}
        onClick={() => show(!open())}
      />
      {() => open() && <Menu groups={props.groups()} side="bottom" align="end" gap={6} onClose={() => show(false)} />}
    </view>
  );
}
