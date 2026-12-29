import { loading } from "../connections/common";
import { app, apps, feed, post, type Child } from "@lantharos/adler";
import { Button, colors, Dialog, Icon, IconButton, Switch, t } from "@luft/porcelain";
import { AddTile, Dashboard } from "./dashboard";
import { row } from "../controls";
import { chooseOption, computer, empty, setDialog, type Choice } from "./shared";

export function appIcon(src: string, size = 34) {
  return src ? (
    <image style={{ width: size, height: size, shrink: 0 }} src={src} fit="contain" />
  ) : (
    <Icon name="app-window" size={size} color={colors.muted} />
  );
}

export function chooseApp(title: string, choices: Choice<string>[], current: string | null, select: (id: string) => void) {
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
    if (inline) {
      const tiles = entries.map((entry) => (
        <view class="grow items-center gap-2.5 py-2.5 px-3.5 rounded-[18px] bg-raised" style={{ minHeight: 60 }}>
          {appIcon(installedIcon(entry.id), 30)}
          <view class="grow min-w-0 text-sm truncate">{entry.name}</view>
          {!preview && entry.removable && (
            <IconButton
              icon="x"
              label={t("settings-apps-startup-remove", { app: entry.name })}
              onClick={() => send(entry.id, "remove")}
            />
          )}
          {preview ? (
            <view class="text-sm text-muted">
              {t(entry.enabled ? "settings-sound-system-on" : "settings-sound-system-off")}
            </view>
          ) : (
            <Switch
              label={t("settings-apps-startup-app", { app: entry.name })}
              checked={entry.enabled}
              onChange={(on) => send(entry.id, on ? "enable" : "disable")}
            />
          )}
        </view>
      ));
      if (choices.length) tiles.push(<AddTile label={t("settings-apps-startup-add")} onClick={choose} />);
      return tiles.length > 0 && <Dashboard items={tiles} />;
    }
    const add = choices.length > 0 && <Button label={t("settings-apps-startup-add")} onClick={choose} />;
    if (!entries.length) return empty("app-window", "settings-adler-startup-empty", add);
    return (
      <>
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
        {add && <view class="pt-3 px-2">{add}</view>}
      </>
    );
  };
}

type Grants = Record<string, Record<string, boolean>>;
export function Permissions({ inline = false }: { inline?: boolean } = {}) {
  const grants = feed<Grants | null>("settings.grants");
  const open = (id: string, name: string) =>
    setDialog(() => () => (
      <Dialog title={name} onClose={() => setDialog(null)}>
        <view class="flex-col">
          {() =>
            Object.entries(grants()?.[id] ?? {}).map(([key, allowed]) => {
              const label = t("settings-apps-" + key);
              return row(
                label,
                computer().preview ? (
                  t(allowed ? "settings-adler-allowed" : "settings-adler-denied")
                ) : (
                  <Switch
                    label={label}
                    checked={allowed}
                    onChange={(allowed) => post("settings.grant", { app: id, key, allowed })}
                  />
                ),
              );
            })
          }
        </view>
      </Dialog>
    ));
  return () => {
    const list = grants();
    if (list === undefined) return loading();
    if (!list) return empty("shield-alert", "settings-adler-permissions-unavailable");
    if (!Object.keys(list).length) return empty("shield-check", "settings-adler-permissions-empty");
    const items = Object.entries(list)
      .map(([id, values]) => {
        const info = app(id);
        return { id, values, name: info.name || id, icon: info.file && info.icon };
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ id, values, name, icon }) => {
        if (inline) {
          const granted = Object.entries(values)
            .filter(([, allowed]) => allowed)
            .map(([key]) => t("settings-apps-" + key));
          return (
            <view
              class="grow items-center gap-3 p-3.5 rounded-[18px] bg-raised hover:bg-hover"
              style={{ minHeight: 66, pressed: { background: colors.selected } }}
              onClick={() => open(id, name)}
              accessibility={{ role: "button", label: name }}
            >
              {appIcon(icon)}
              <view class="grow min-w-0 flex-col gap-0.5">
                <view class="text-sm font-medium truncate">{name}</view>
                <view class="text-muted text-[13px] truncate">
                  {granted.length ? granted.join(", ") : t("settings-apps-sandbox-only")}
                </view>
              </view>
            </view>
          );
        }
        const permissions = Object.keys(values).map((key) => t("settings-apps-" + key));
        const states = Object.values(values);
        const status =
          states.length === 1
            ? t(states[0] ? "settings-adler-allowed" : "settings-adler-denied")
            : t("settings-apps-permissions-allowed", { allowed: states.filter(Boolean).length, total: states.length });
        return (
          <AppRow icon={icon} name={name} detail={permissions.join(", ")} open={() => open(id, name)}>
            <view class="text-sm text-muted">{status}</view>
          </AppRow>
        );
      });
    return inline ? <Dashboard columns={2} items={items} /> : items;
  };
}
