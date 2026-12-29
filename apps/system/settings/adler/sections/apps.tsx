import { grants, showAccess, summary } from "../permissions/access";
import { loading } from "../connections/common";
import { app, apps, feed, post, type Child } from "@lantharos/adler";
import { Button, colors, Icon, IconButton, Switch, t } from "@luft/porcelain";
import { Dashboard } from "./dashboard";
import { Group, heading } from "../controls";
import { chooseOption, computer, empty, type Choice } from "./shared";

export function appIcon(src: string, size = 34) {
  return src ? (
    <image style={{ width: size, height: size, shrink: 0 }} src={src} fit="contain" />
  ) : (
    <Icon name="app-window" size={size} color={colors.muted} />
  );
}

export function chooseApp(
  title: string,
  choices: Choice<string>[],
  current: string | null,
  select: (id: string) => void,
) {
  chooseOption(title, choices, () => current, select, {
    icon: (id) => appIcon(app(id).icon, 26),
    search: t("settings-apps-search"),
  });
}

export function AppRow(props: { icon: string; name: string; detail?: string; children?: Child; open?: () => void }) {
  return (
    <view
      class="items-center gap-3 rounded-[12px] px-2"
      style={{ minHeight: props.detail ? 65 : 54, hover: props.open ? { background: colors.hover } : undefined }}
      onClick={props.open}
      accessibility={props.open ? { role: "button", label: props.name } : undefined}
    >
      {appIcon(props.icon)}
      <view class="grow min-w-0 flex-col gap-0.5">
        <view class="truncate text-[15px] font-medium">{props.name}</view>
        {props.detail && <view class="text-sm text-muted truncate">{props.detail}</view>}
      </view>
      {props.children}
      {props.open && <Icon name="chevron-right" size={15} color={colors.muted} />}
    </view>
  );
}

function installedIcon(id: string) {
  const info = app(id);
  return info.file && info.icon;
}

interface Entry {
  id: string;
  name: string;
  enabled: boolean;
  removable: boolean;
}
export function Startup({ inline = false }: { inline?: boolean } = {}) {
  const list = feed<Entry[]>("settings.startup");
  const send = (id: string, action: string) => post("settings.startup", { id, action });
  return () => {
    const entries = list();
    if (!entries) return loading();
    const preview = computer().preview;
    const existing = new Set(entries.map((entry) => entry.id));
    const choices = preview
      ? []
      : apps()
          .filter((item) => item.launchable && !existing.has(item.id + ".desktop"))
          .map((item) => ({ id: item.id + ".desktop", label: item.name }))
          .sort((a, b) => a.label.localeCompare(b.label));
    const choose = () => chooseApp(t("settings-apps-startup-add-title"), choices, null, (id) => send(id, "add"));
    const add = choices.length > 0 && <Button label={t("settings-apps-startup-add")} onClick={choose} />;
    if (!inline && !entries.length) return empty("app-window", "settings-startup-empty", add);
    return (
      <>
        {inline && heading("settings-apps-startup", add)}
        {!!entries.length && (
          <Group>
            {entries.map((entry) => (
              <AppRow icon={installedIcon(entry.id)} name={entry.name}>
                {preview ? (
                  <view class="text-muted text-sm">
                    {t(entry.enabled ? "settings-sound-system-on" : "settings-sound-system-off")}
                  </view>
                ) : (
                  <view class="items-center gap-3">
                    {entry.removable && (
                      <IconButton
                        icon="x"
                        label={t("settings-apps-startup-remove", { app: entry.name })}
                        onClick={() => send(entry.id, "remove")}
                      />
                    )}
                    <Switch
                      label={t("settings-apps-startup-app", { app: entry.name })}
                      checked={entry.enabled}
                      onChange={(on) => send(entry.id, on ? "enable" : "disable")}
                    />
                  </view>
                )}
              </AppRow>
            ))}
          </Group>
        )}
        {!inline && add && <view class="pt-3 px-2">{add}</view>}
      </>
    );
  };
}

export function Permissions({ inline = false }: { inline?: boolean } = {}) {
  return () => {
    const list = grants();
    if (list === undefined) return loading();
    if (!list) return empty("shield-alert", "settings-permissions-unavailable");
    if (!list.length) return empty("shield-check", "settings-permissions-empty");
    const items = list.map((record) => {
      const icon = record.icon ?? "";
      const detail = summary(record);
      const open = () => showAccess(record);
      if (!inline) return <AppRow icon={icon} name={record.name} detail={detail} open={open} />;
      return (
        <view
          class="grow items-center gap-3 p-3.5 rounded-[18px] bg-raised hover:bg-hover"
          style={{ minHeight: 66, pressed: { background: colors.selected } }}
          onClick={open}
          accessibility={{ role: "button", label: record.name }}
        >
          {appIcon(icon)}
          <view class="grow min-w-0 flex-col gap-0.5">
            <view class="text-sm font-medium truncate">{record.name}</view>
            <view class="text-muted text-[13px] truncate">{detail}</view>
          </view>
        </view>
      );
    });
    return inline ? <Dashboard columns={2} items={items} /> : items;
  };
}
