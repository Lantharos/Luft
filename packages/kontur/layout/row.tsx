import type { Accessor, Child, Style } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { Mark } from "../controls/mark.tsx";
import { Switch } from "../controls/switch.tsx";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";

export interface RowProps {
  label: string;
  icon?: string;
  /** Artwork in place of an icon, such as an app’s. */
  leading?: Child;
  /** For what the label can’t say. Most rows need none. */
  detail?: string | null | false | Accessor<string | null | undefined | false>;
  /** What went wrong, shown in place of the detail. */
  problem?: Accessor<string | null | undefined | false>;
  children?: Child;
}

interface PressProps {
  onClick?: () => void;
  role?: "button" | "switch" | "checkbox" | "radio";
  checked?: Accessor<boolean>;
  disabled?: Flag;
}

export function Row({ label, icon, leading, detail, problem, children, ...press }: RowProps & PressProps) {
  const wrong = () => problem?.() || null;
  const more = () => wrong() ?? (typeof detail === "function" ? detail() : detail);
  const disabled = () => active(press.disabled);
  const interactive = (): Style =>
    disabled()
      ? { opacity: 0.5 }
      : { group: true, hover: { background: colors.hover }, pressed: { background: colors.selected } };
  return (
    <view
      class="items-center gap-3.5 px-3 py-1.5 rounded-row"
      style={() => ({ minHeight: more() ? 60 : 52, ...(press.onClick ? interactive() : {}) })}
      onClick={press.onClick && (() => !disabled() && press.onClick!())}
      accessibility={
        press.onClick
          ? () => ({ role: press.role ?? "button", label, checked: press.checked?.(), disabled: disabled() })
          : undefined
      }
    >
      {leading ?? (icon && <Icon name={icon} size={18} />)}
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-label font-medium text-text truncate">{label}</view>
        {() => {
          const text = more();
          return (
            text && (
              <view class="text-caption" style={{ color: wrong() ? colors.danger : colors.muted }}>
                {text}
              </view>
            )
          );
        }}
      </view>
      {children}
    </view>
  );
}

export function LinkRow({ value, ...props }: RowProps & { value?: Child; onClick: () => void; disabled?: Flag }) {
  return (
    <Row {...props}>
      {value !== undefined && (
        <view class="text-body text-muted truncate" style={{ maxWidth: "55%" }}>
          {value}
        </view>
      )}
      <Icon name="chevron-right" size={14} color={colors.muted} />
    </Row>
  );
}

export function ValueRow({ value, ...props }: RowProps & { value: Child }) {
  return (
    <Row {...props}>
      <view class="text-body text-muted truncate" style={{ maxWidth: "65%" }}>
        {value}
      </view>
    </Row>
  );
}

type SwitchRowProps = RowProps & { checked: Accessor<boolean>; onChange: (value: boolean) => void; disabled?: Flag };

/** The whole row is the switch, so there is one thing to press. Buttons that belong to it go before the switch. */
export function SwitchRow({ checked, onChange, children, ...props }: SwitchRowProps) {
  return (
    <Row {...props} role="switch" checked={checked} onClick={() => onChange(!checked())}>
      {children}
      <Switch label={props.label} checked={checked} onChange={onChange} focusable={false} />
    </Row>
  );
}

/** Several of these can be on at once, such as what to include in a backup. */
export function CheckRow({ checked, onChange, ...props }: Omit<SwitchRowProps, "leading" | "icon">) {
  return (
    <Row
      {...props}
      role="checkbox"
      checked={checked}
      onClick={() => onChange(!checked())}
      leading={<Mark checked={checked} />}
    />
  );
}

interface ChoicesProps<T> {
  label: string;
  current: Accessor<T>;
  options: readonly (readonly [value: T, label: string, detail?: string])[];
  choose: (value: T) => void;
  disabled?: Flag;
}

/** One of a few choices that need room to say what they mean. */
export function Choices<T extends string | number | boolean>({
  label,
  current,
  options,
  choose,
  disabled,
}: ChoicesProps<T>) {
  return (
    <view class="flex-col bg-raised rounded-group p-1" focusGroup accessibility={{ role: "group", label }}>
      {options.map(([value, title, detail]) => {
        const checked = () => current() === value;
        return (
          <Row
            label={title}
            detail={detail}
            role="radio"
            checked={checked}
            disabled={disabled}
            onClick={() => choose(value)}
            leading={<Mark round checked={checked} />}
          />
        );
      })}
    </view>
  );
}
