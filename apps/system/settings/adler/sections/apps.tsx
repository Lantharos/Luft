import { app, apps, feed, post } from "@lantharos/adler";
import { Dialog, IconButton, Spinner, Switch, t } from "@luft/porcelain";
import { row } from "../controls";
import { computer, jump, picker, setDialog } from "./shared";

const loading = () => (
  <view class="items-center justify-center h-20">
    <Spinner />
  </view>
);
const empty = (key: string) => <view class="py-4 text-muted text-sm">{t(key)}</view>;

interface Entry {
  id: string;
  name: string;
  enabled: boolean;
  removable: boolean;
}
export function Startup() {
  const list = feed<Entry[]>("settings.startup");
  const send = (id: string, action: string) => post("settings.startup", { id, action });
  return () => {
    const entries = list();
    if (!entries) return loading();
    const choices = computer().preview
      ? []
      : apps()
          .filter((item) => item.launchable && !entries.some((entry) => entry.id === item.id + ".desktop"))
          .map((item) => ({ id: item.id + ".desktop", label: item.name }))
          .sort((a, b) => a.label.localeCompare(b.label));
    return (
      <>
        {choices.length > 0 &&
          picker(
            t("settings-apps-startup-add-title"),
            "plus",
            choices,
            () => null,
            (id) => send(id, "add"),
          )}
        {!entries.length && empty("settings-adler-startup-empty")}
        {entries.map((entry) =>
          row(
            entry.name,
            computer().preview ? (
              t(entry.enabled ? "settings-sound-system-on" : "settings-sound-system-off")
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
            ),
          ),
        )}
      </>
    );
  };
}

type Grants = Record<string, Record<string, boolean>>;
export function Permissions() {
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
    if (!list) return empty("settings-adler-permissions-unavailable");
    if (!Object.keys(list).length) return empty("settings-adler-permissions-empty");
    return Object.entries(list)
      .map(([id, values]) => ({ id, values, name: app(id).name || id }))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ id, values, name }) => {
        const states = Object.values(values);
        return jump(
          name,
          "shield-check",
          () => open(id, name),
          t("settings-apps-permissions-allowed", { allowed: states.filter(Boolean).length, total: states.length }),
        );
      });
  };
}
