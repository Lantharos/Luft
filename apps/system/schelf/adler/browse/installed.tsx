import { createMemo, createSignal, textScale, type Key } from "@lantharos/adler";
import { colors, Icon, IconButton, t } from "@luft/porcelain";
import { ActivityFor } from "../management/activity.tsx";
import { launcher } from "../management/launcher.ts";
import { locked } from "../permissions/policy.tsx";
import { remove } from "../store/actions.tsx";
import { shortcut } from "../store/updates.tsx";
import { preview, type Installed } from "../store/data.ts";
import { Artwork, type ListingProps } from "./tiles.tsx";

interface Action {
  label: string;
  run: () => void;
}

function More({
  name,
  record,
  details,
  start,
}: {
  name: string;
  record?: Installed;
  details: () => void;
  start?: () => void;
}) {
  const [open, toggle] = createSignal(false);
  const close = () => toggle(false);
  function menu() {
    const actions: Action[] = [];
    if (start) actions.push({ label: t("installed-open"), run: start });
    actions.push({ label: t("installed-details"), run: details });
    if (record && !preview()) {
      const update = shortcut(record);
      if (update) actions.push(update);
      if (record.removable && !locked("remove/" + record.key)) {
        actions.push({ label: t("installed-remove"), run: () => remove(record, name) });
      }
    }
    const [highlight, pick] = createSignal(-1);
    function activate(action: Action) {
      close();
      action.run();
    }
    function key(event: Key) {
      if (event.key === "Escape") return close();
      if (event.key === "Down") pick((highlight() + 1) % actions.length);
      if (event.key === "Up") pick(highlight() <= 0 ? actions.length - 1 : highlight() - 1);
      const action = actions[highlight()];
      if (action && (event.key === "Return" || event.key === "KP_Enter")) activate(action);
    }
    return (
      <popup
        side="bottom"
        align="end"
        gap={5}
        onClose={close}
        onKey={key}
        class="w-[200px] flex-col p-1.5 rounded-[15px] bg-toolbar text-text"
        style={{ borderWidth: 1, borderColor: colors.line }}
      >
        {actions.map((action, i) => (
          <view
            class="min-h-[34px] px-2.5 rounded-[9px] items-center hover:bg-hover"
            style={() => ({ background: highlight() === i ? colors.selected : undefined })}
            accessibility={{ role: "button", label: action.label }}
            onHover={(inside) => pick(inside ? i : -1)}
            onClick={() => activate(action)}
          >
            {action.label}
          </view>
        ))}
      </popup>
    );
  }
  return (
    <view class="relative shrink-0">
      <IconButton
        icon="ellipsis"
        label={t("installed-more", { name })}
        selected={open}
        onClick={() => toggle(!open())}
      />
      {() => open() && menu()}
    </view>
  );
}

export function InstalledItems({ items, show, packages }: ListingProps & { packages: boolean }) {
  const [width, resize] = createSignal(0);
  const tile = createMemo(() => {
    const span = width() + 12;
    const columns = packages ? 1 : Math.max(1, Math.floor(span / (218 * textScale())));
    return Math.max(0, Math.floor(span / columns) - 12);
  });
  return (
    <view class="flex-wrap gap-3" onLayout={(w) => resize(Math.floor(w))}>
      {items.map((item) => {
        const { record, ready, start } = launcher(item);
        const details = () => show(item);
        const services =
          packages &&
          record?.services
            .filter((service) => service.on)
            .map((service) => service.unit)
            .join(", ");
        const caption =
          packages &&
          [record?.version, services ? t("installed-runs", { services }) : record?.origin].filter(Boolean).join(" · ");
        const actions = () => (
          <More name={item.name} record={record} details={details} start={ready ? start : undefined} />
        );
        return (
          <view
            class="items-center pr-1.5 rounded-[16px] bg-raised"
            style={() => ({ width: tile(), settle: "snappy" })}
          >
            <view
              class="grow w-0 gap-2 pl-3 py-3 items-center rounded-[16px] hover:bg-hover active:bg-selected"
              accessibility={{ role: "button", label: item.name }}
              onClick={details}
            >
              {packages && !item.icon ? (
                <Icon name="package" size={32} color={colors.soft} />
              ) : (
                <Artwork item={item} size={40} />
              )}
              <view class="flex-col w-0 grow gap-1">
                <view class="text-text text-[15px] font-medium truncate">{item.name}</view>
                {caption && <view class="text-muted text-[13px] truncate">{caption}</view>}
              </view>
            </view>
            {record ? (
              <ActivityFor compact keys={[record.key]} idle={actions} />
            ) : ready ? (
              actions()
            ) : (
              <IconButton icon="chevron-right" label={t("installed-details")} onClick={details} />
            )}
          </view>
        );
      })}
    </view>
  );
}
