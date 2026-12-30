import type { Accessor, Child, Style } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import { Select } from "../controls/select.tsx";
import { Switch } from "../controls/switch.tsx";
import { colors } from "../theme/colors.ts";
import { active, type Flag } from "../theme/flag.ts";

/** A page's sections, spaced so one ends before the next begins. */
export function Sections({ children }: { children: Child }) {
  return <view class="flex-col gap-7">{children}</view>;
}

export function Section({ title, action, children }: { title?: string; action?: Child; children: Child }) {
  return (
    <view class="flex-col gap-2.5">
      {title && (
        <view class="items-center justify-between gap-3 pl-4" style={{ minHeight: 20 }}>
          <view class="min-w-0 truncate text-[15px] font-semibold text-text" accessibility={{ role: "heading" }}>
            {title}
          </view>
          {action}
        </view>
      )}
      {children}
    </view>
  );
}

export function Group({ children }: { children: Child }) {
  return <view class="flex-col bg-raised rounded-[16px] p-1">{children}</view>;
}

interface RowProps {
  label: string;
  icon?: string;
  /** Artwork in place of an icon, such as an app’s. */
  leading?: Child;
  /** For what the label can’t say. Most rows need none. */
  detail?: string;
  children?: Child;
}

interface PressProps {
  onClick?: () => void;
  role?: "button" | "switch";
  checked?: Accessor<boolean>;
  disabled?: Flag;
}

export function Row({ label, icon, leading, detail, children, ...press }: RowProps & PressProps) {
  const disabled = () => active(press.disabled);
  const interactive = (): Style =>
    disabled() ? { opacity: 0.5 } : { hover: { background: colors.hover }, pressed: { background: colors.selected } };
  return (
    <view
      class="items-center gap-3.5 px-3 py-1.5 rounded-[12px]"
      style={() => ({ minHeight: detail ? 60 : 52, ...(press.onClick ? interactive() : {}) })}
      onClick={press.onClick && (() => !disabled() && press.onClick!())}
      accessibility={
        press.onClick
          ? () => ({ role: press.role ?? "button", label, checked: press.checked?.(), disabled: disabled() })
          : undefined
      }
    >
      {leading ?? (icon && <Icon name={icon} size={18} />)}
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="text-[15px] font-medium text-text truncate">{label}</view>
        {detail && <view class="text-[13px] text-muted">{detail}</view>}
      </view>
      {children}
    </view>
  );
}

export function LinkRow({ value, ...props }: RowProps & { value?: Child; onClick: () => void }) {
  return (
    <Row {...props}>
      {value !== undefined && (
        <view class="text-sm text-muted truncate" style={{ maxWidth: "55%" }}>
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
      <view class="text-sm text-muted truncate" style={{ maxWidth: "65%" }}>
        {value}
      </view>
    </Row>
  );
}

type SwitchRowProps = RowProps & { checked: Accessor<boolean>; onChange: (value: boolean) => void; disabled?: Flag };

/** The whole row is the switch, so there is one thing to press and one stop for Tab. */
export function SwitchRow({ checked, onChange, ...props }: SwitchRowProps) {
  return (
    <Row {...props} role="switch" checked={checked} onClick={() => onChange(!checked())}>
      <Switch label={props.label} checked={checked} onChange={onChange} focusable={false} />
    </Row>
  );
}

type SelectRowProps<T> = RowProps & {
  current: Accessor<T>;
  options: readonly (readonly [T, string])[];
  choose: (value: T) => void;
  disabled?: Flag;
};

export function SelectRow<T extends string | number | boolean>(props: SelectRowProps<T>) {
  const { label, icon, leading, detail, ...select } = props;
  return (
    <Row label={label} icon={icon} leading={leading} detail={detail}>
      <Select label={label} {...select} />
    </Row>
  );
}
