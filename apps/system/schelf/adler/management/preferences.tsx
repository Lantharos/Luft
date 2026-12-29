import { options } from "../permissions/panel.tsx";
import { createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, Scroll, Spinner, Switch, t } from "@luft/porcelain";
import { permissions, type Access } from "../store/access.ts";
import { preview, type Installed, type Response } from "../store/data.ts";

interface Target {
  key: string;
  name: string;
  appImage?: boolean;
  askFullAccess?: boolean;
}
interface State extends Access {
  restart?: boolean;
  allow: boolean;
  banners: boolean;
  "lock-screen": boolean;
  "lock-screen-content": boolean;
  lockEnabled: boolean;
  keep: boolean;
  sound: string;
  dnd: string;
}
type Page = "restart" | "main" | "fullAccess" | "sound" | "dnd";
const [target, choose] = createSignal<Target | null>(null);
const preferences = feed<Response<State> & { key: string }>("schelf.preferences");

function Row({ label, icon, open }: { label: string; icon: string; open: () => void }) {
  return (
    <view
      class="h-11 items-center px-3 gap-3 rounded-xl hover:bg-hover"
      accessibility={{ role: "button", label }}
      onClick={open}
    >
      <Icon name={icon} />
      <view class="grow">{label}</view>
      <Icon name="go-next" size={16} />
    </view>
  );
}
export function reviewAccess(record: Installed, askFullAccess = false) {
  choose({ key: record.key, name: record.name, appImage: record.source === "appImage", askFullAccess });
}
export function Preferences({ record, desktop, name }: { record?: Installed; desktop?: string; name: string }) {
  return (
    <>
      {!!record?.services.length && (
        <Row icon="wrench" label={t("app-services")} open={() => options("services/" + record.key, name)} />
      )}
      {desktop && (
        <Row
          icon="pen-tool"
          label={t("app-name-and-icon")}
          open={() => options("launcher/" + desktop.replace(/\.desktop$/, "") + ".desktop", name)}
        />
      )}
      {record && (record.source === "flatpak" || record.source === "appImage") && (
        <Row icon="drive-harddisk" label={t("app-places")} open={() => options(record.key, name)} />
      )}
      {desktop && (
        <Row
          icon="bell"
          label={t("app-notifications")}
          open={() => choose({ key: "notify/" + desktop.replace(/\.desktop$/, "") + ".desktop", name })}
        />
      )}
      {record && (record.source === "flatpak" || record.source === "appImage") && (
        <Row icon="shield-check" label={t("app-sandbox-title", { name })} open={() => reviewAccess(record)} />
      )}
    </>
  );
}
export function PreferenceDialog() {
  const selected = target();
  if (!selected) return null;
  const { key, name, appImage } = selected;
  const notifications = key.startsWith("notify/");
  const [page, setPage] = createSignal<Page>("main");
  const [busy, wait] = createSignal("loading");
  const [error, fail] = createSignal("");
  const [current, setCurrent] = createSignal<State | null>(null);
  const initial = untrack(preferences);
  const close = () => {
    if (busy()) return;
    if (page() !== "main") setPage("main");
    else choose(null);
  };
  const change = (setting?: string, on?: boolean | string) => {
    wait(setting ?? "loading");
    fail("");
    post("schelf.preferences", { key, setting, on });
  };
  createEffect(() => {
    const reply = preferences();
    if (reply?.key !== key || reply === initial) return;
    if (reply.data) {
      const ask = selected.askFullAccess && !untrack(current) && !reply.data.fullAccess && !untrack(preview);
      setCurrent(reply.data);
      setPage(ask ? "fullAccess" : reply.data.restart ? "restart" : "main");
    }
    fail(reply.error ?? "");
    wait("");
  });
  change();
  const toggle = (setting: string, label: string, on: boolean) => (
    <view class="h-11 gap-3 items-center">
      <view class="grow">{label}</view>
      {() =>
        busy() === setting ? (
          <Spinner />
        ) : preview() ? (
          <view class="text-sm text-muted">{t(on ? "store-on" : "store-off")}</view>
        ) : (
          <Switch
            label={label}
            checked={on}
            onChange={(value) => {
              if (busy()) return;
              if (value && setting === "fullAccess") setPage("fullAccess");
              else change(setting, value);
            }}
          />
        )
      }
    </view>
  );
  const alerts = (state: State) => (
    <view class="flex-col">
      {toggle("allow", t("app-notifications-allow"), state.allow)}
      {state.allow && (
        <>
          {toggle("banners", t("app-notifications-banners"), state.banners)}
          {toggle("keep", t("app-notifications-keep"), state.keep)}
          {state.lockEnabled ? (
            <>
              {toggle("lock-screen", t("app-notifications-lock-screen"), state["lock-screen"])}
              {state["lock-screen"] &&
                toggle("lock-screen-content", t("app-notifications-lock-screen-content"), state["lock-screen-content"])}
            </>
          ) : (
            <view class="text-muted text-sm py-2">{t("app-notifications-lock-screen-hidden")}</view>
          )}
          {(["sound", "dnd"] as const).map((setting) => (
            <view class="items-center h-11 gap-2">
              <view class="grow">{t("app-notifications-" + setting)}</view>
              <Button
                label={t("app-notifications-" + setting + "-" + state[setting])}
                disabled={() => !!busy() || !!preview()}
                onClick={() => setPage(setting)}
              />
            </view>
          ))}
        </>
      )}
    </view>
  );
  const sandbox = (state: State) => {
    const granted = state.access;
    return (
      <view class="flex-col gap-1">
        {toggle("fullAccess", t("app-full-access"), !!state.fullAccess)}
        {state.fullAccess ? (
          <view class="text-muted text-sm">{t("app-full-access-on")}</view>
        ) : (
          <>
            {appImage && granted && (
              <>
                {toggle("microphone", t("app-sandbox-microphone"), !!granted.devices?.includes("microphone"))}
                {toggle("camera", t("app-sandbox-camera"), !!granted.devices?.includes("camera"))}
                {!granted.filesystems?.includes("home") &&
                  toggle("downloads", t("app-sandbox-downloads"), !!granted.filesystems?.includes("xdg-download"))}
                {toggle("x11", t("app-sandbox-x11"), !!granted.sockets?.includes("x11"))}
              </>
            )}
            <view class="h-[98px] mt-2">
              <Scroll>
                <view class="text-sm text-muted">{permissions(state).join(" · ")}</view>
              </Scroll>
            </view>
          </>
        )}
      </view>
    );
  };
  return () => {
    const section = page();
    const full = section === "fullAccess";
    const title =
      section === "restart"
        ? t("app-restart-title", { name })
        : full
          ? t("app-full-access-consent-title", { name })
          : section !== "main"
            ? t("app-notifications-" + section)
            : notifications
              ? t("app-notifications")
              : t("app-sandbox-title", { name });
    const body = () => {
      const state = current();
      if (!state)
        return busy() ? (
          <view class="justify-center h-16">
            <Spinner />
          </view>
        ) : (
          <view>
            <Button label={t("discover-try-again")} onClick={() => change()} />
          </view>
        );
      if (section === "restart") return <view>{t("app-restart-description")}</view>;
      if (full)
        return (
          <view class="flex-col gap-2">
            <view>{t("app-full-access-consent-description", { name })}</view>
            <view class="text-muted">{t("store-all-access")}</view>
          </view>
        );
      if (section === "main") return notifications ? alerts(state) : sandbox(state);
      const options = section === "sound" ? ["automatic", "luft", "app", "none"] : ["never", "urgent", "always"];
      return (
        <view class="flex-col">
          {options.map((option) => (
            <view
              class="h-11 px-3 items-center rounded-xl hover:bg-hover"
              accessibility={{
                role: "button",
                label: t("app-notifications-" + section + "-" + option),
                checked: state[section] === option,
              }}
              onClick={() => {
                if (!busy()) change(section, option);
              }}
            >
              <view class="grow">{t("app-notifications-" + section + "-" + option)}</view>
              {state[section] === option && <Icon name="object-select" size={16} />}
            </view>
          ))}
        </view>
      );
    };
    return (
      <Dialog
        title={title}
        onClose={close}
        actions={
          <>
            <Button
              label={t(section === "main" ? "ui-dialog-done" : "ui-dialog-cancel")}
              onClick={close}
              disabled={() => !!busy()}
            />
            {section === "restart" && (
              <Button primary label={t("app-restart")} onClick={() => change("restart", true)} busy={() => !!busy()} />
            )}
            {full && (
              <Button
                primary
                label={t("app-full-access-consent-confirm")}
                onClick={() => change("fullAccess", true)}
                busy={() => !!busy()}
              />
            )}
          </>
        }
      >
        <view class="flex-col text-sm gap-2">
          {body}
          {() => error() && <view class="text-muted">{error()}</view>}
        </view>
      </Dialog>
    );
  };
}
