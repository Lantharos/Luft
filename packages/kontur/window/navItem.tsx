import { batch, createMemo, motion, type Child, type Color } from "@lantharos/adler";
import { Icon } from "../controls/icon.tsx";
import type { Action } from "../controls/iconButton.tsx";
import { focusSearch, showSidebar } from "../input/focus.ts";
import { colors } from "../theme/colors.ts";
import { active } from "../theme/flag.ts";
import { press } from "../theme/motion.ts";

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
        focusRing
        class="absolute rounded-row"
        style={() => ({
          inset,
          background: selected() ? colors.selected : undefined,
          layoutId: props.sidebar && selected() && motion() === "full" ? "sidebar-selection" : undefined,
          groupHover: selected() ? undefined : { background: colors.hover },
          groupPressed: { background: colors.selected },
        })}
      />
      <view
        class="items-center justify-center size-6 rounded-small shrink-0"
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
        <view class="text-body truncate" style={() => ({ fontWeight: selected() ? 600 : 500 })}>
          {props.label}
        </view>
        {props.detail && <view class="text-caption text-muted truncate">{props.detail}</view>}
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
