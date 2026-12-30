import { createSignal, textScale, type Child } from "@lantharos/adler";
import { Button, Dialog, Icon, colors, t } from "@luft/kontur";
import { close, scroll } from "../connections/common";
import { setDialog } from "./shared";

export function more(title: string, render: () => Child, action = "settings-more") {
  return (
    <view class="mt-5">
      <MoreButton
        label={t(action)}
        onClick={() =>
          setDialog(() => () => (
            <Dialog
              title={t(title)}
              size="large"
              onClose={close}
              actions={<Button label={t("ui-dialog-done")} primary onClick={close} />}
            >
              {scroll(render())}
            </Dialog>
          ))
        }
      />
    </view>
  );
}

export function MoreButton({ label = t("settings-more"), onClick }: { label?: string; onClick: () => void }) {
  return (
    <view
      class="items-center gap-2 h-9 px-4 rounded-row bg-hover hover:bg-selected"
      style={{ pressed: { background: colors.selected } }}
      accessibility={{ role: "button", label }}
      onClick={onClick}
    >
      <Icon name="ellipsis" size={15} color={colors.muted} />
      <view class="text-body font-medium">{label}</view>
    </view>
  );
}

export function Dashboard({ items, columns = 3 }: { items: Child[]; columns?: number }) {
  const [width, resize] = createSignal(0);
  const count = () => Math.max(1, Math.min(columns, Math.floor((width() + 12) / (218 * textScale()))));
  return (
    <view class="flex-wrap gap-3" onLayout={(w) => resize(w)}>
      {items.map((item) => (
        <view class="flex-col" style={() => ({ width: Math.max(0, Math.floor((width() + 12) / count()) - 12) })}>
          {item}
        </view>
      ))}
    </view>
  );
}

export function AddTile({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <view
      class="grow items-center justify-center px-3 gap-2 bg-raised hover:bg-hover rounded-group"
      style={{ minHeight: 60, pressed: { background: colors.selected } }}
      onClick={onClick}
      accessibility={{ role: "button", label }}
    >
      <Icon name="plus" size={17} />
      <view class="truncate text-body font-medium">{label}</view>
    </view>
  );
}

export function caption(icon: Child, label: string, arrow = false, action?: Child) {
  return (
    <view class="items-center gap-2">
      {typeof icon === "string" ? <Icon name={icon} size={15} color={colors.muted} /> : icon}
      <view class="grow min-w-0 truncate text-caption text-muted">{label}</view>
      {action}
      {arrow && <Icon name="chevron-right" size={14} color={colors.muted} />}
    </view>
  );
}
