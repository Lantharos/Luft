import { createSignal, untrack, type Accessor, type Child } from "@lantharos/adler";
import { openDialog } from "../overlay/dialogs.tsx";
import { Menu, type MenuItem } from "../overlay/menu.tsx";
import { PickerDialog } from "../overlay/picker.tsx";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";
import { t } from "../theme/locale.ts";
import { Icon } from "./icon.tsx";
import { IconButton } from "./iconButton.tsx";

export interface SelectProps<T> {
  label: string;
  current: Accessor<T>;
  options: readonly (readonly [T, string])[];
  choose: (value: T) => void;
  disabled?: Flag;
  /** A picture for each choice, for the size it should be. */
  leading?: (value: T, size: number) => Child;
  /** What stands at the end of each choice when there are enough of them for a dialog. */
  trailing?: (value: T) => Child;
  /** Other words that find a choice when there are enough of them to search. */
  terms?: (value: T) => string;
}

const LONGEST_MENU = 12;

/** Opens a menu of choices, or a dialog with a search field when there are many. */
export function createChoice<T extends string | number | boolean>(props: SelectProps<T>) {
  const [open, show] = createSignal(false);
  const items = (): MenuItem[] =>
    props.options.map(([value, label]) => ({
      label,
      leading: props.leading && (() => props.leading!(value, 18)),
      checked: value === props.current(),
      run: () => {
        if (value !== props.current()) props.choose(value);
      },
    }));
  const pick = () =>
    openDialog((close) => (
      <PickerDialog<T>
        title={props.label}
        current={props.current}
        options={props.options}
        choose={props.choose}
        leading={props.leading && ((value) => props.leading!(value, 26))}
        trailing={props.trailing}
        terms={props.terms}
        onClose={close}
      />
    ));
  return {
    open,
    shown: () => props.options.find(([value]) => value === props.current())?.[1] ?? t("ui-select-placeholder"),
    press: () => (props.options.length > LONGEST_MENU ? pick() : show(!open())),
    menu: () =>
      open() && <Menu focusFirst groups={[items()]} side="bottom" align="end" gap={6} onClose={() => show(false)} />,
  };
}

/** One of several choices, by name. A wide one fills the room it’s given, such as in a form. */
export function Select<T extends string | number | boolean>(props: SelectProps<T> & { wide?: boolean }) {
  const { open, shown, press, menu } = createChoice(props);
  const disabled = () => active(props.disabled);
  return (
    <view
      class="shrink-0 h-9 items-center rounded-full gap-2 pl-4 pr-3"
      style={() => ({
        ...(props.wide ? { grow: 1 } : { maxWidth: 280 }),
        background: open() ? colors.controlHover : colors.control,
        opacity: disabled() ? 0.48 : 1,
        hover: disabled() ? undefined : { background: colors.controlHover },
      })}
      accessibility={() => ({ role: "button", label: props.label, value: shown(), disabled: disabled() })}
      onClick={() => !disabled() && press()}
    >
      {() => props.leading?.(props.current(), 18)}
      <view class="min-w-0 text-body font-medium truncate" style={{ grow: props.wide ? 1 : 0 }}>
        {shown}
      </view>
      <Icon name="chevrons-up-down" size={13} color={colors.muted} />
      {menu}
    </view>
  );
}

export function MenuButton(props: {
  icon: string | Accessor<string>;
  label: string;
  groups: () => MenuItem[][];
  toolbar?: boolean;
  disabled?: Flag;
}) {
  const [open, show] = createSignal(false);
  const { icon } = props;
  return (
    <view>
      {() => (
        <IconButton
          icon={typeof icon === "function" ? icon() : icon}
          label={props.label}
          toolbar={props.toolbar}
          disabled={props.disabled}
          selected={open}
          onClick={() => show(!open())}
        />
      )}
      {() => open() && <Menu groups={untrack(props.groups)} side="bottom" align="end" gap={6} onClose={() => show(false)} />}
    </view>
  );
}
