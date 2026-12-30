import { createEffect, createSignal, feed, post, untrack } from "@lantharos/adler";
import { Button, Dialog, Scroll, Spinner, Switch, TextField, t } from "@luft/kontur";
import { preview, size, type Response } from "../store/data.ts";
interface Target {
  key: string;
  name: string;
}
interface Drive {
  uuid: string;
  drive: string;
  label: string;
  size: number;
  readOnly?: boolean;
  pluggedIn?: boolean;
}
interface Places {
  restart: boolean | null;
  folders: { path: string; readOnly: boolean }[];
  drives: Drive[];
  available: Response<Drive[]>;
}
interface Services {
  services: { unit: string; on: boolean }[];
}
interface Launcher {
  own: string;
  custom: string | null;
  icon: boolean;
  symbolic: boolean;
}
type Send = (action?: string, detail?: object) => void;
const reply = feed<Response<Launcher | Places | Services> & { key: string }>("schelf.options");
const [active, choose] = createSignal<Target | null>(null);
export const options = (key: string, name: string) => choose({ key, name });

function Customize({ data, send }: { data: Launcher; send: Send }) {
  const [name, rename] = createSignal(data.custom ?? "");
  const apply = () => {
    if (!preview()) send("rename", { name: name().trim() });
  };
  return (
    <view class="flex-col gap-3">
      <view class="items-center gap-2">
        <view class="grow min-w-0">
          <TextField value={name} onChange={rename} onSubmit={apply} label={t("app-name")} />
        </view>
        <Button
          label={t("app-rename-confirm")}
          disabled={() => !!preview() || name().trim() === (data.custom ?? "")}
          onClick={apply}
        />
      </view>
      <view class="text-body text-muted">{t("app-rename-description", { name: data.own })}</view>
      {(["icon", "symbolic"] as const).map((key) => {
        const title = t(key === "icon" ? "app-icon" : "app-symbolic-icon");
        return (
          <view class="items-center gap-3 py-1">
            <view class="grow min-w-0 flex-col gap-1">
              <view>{title}</view>
              <view class="text-body text-muted">
                {t(
                  key === "icon"
                    ? data.icon
                      ? "app-icon-custom"
                      : "app-icon-own"
                    : data.symbolic
                      ? "app-symbolic-custom"
                      : "app-symbolic-drawn",
                )}
              </view>
            </view>
            <Button label={t("app-icon-change")} disabled={!!preview()} onClick={() => send(key, { title })} />
          </view>
        );
      })}
      {(data.icon || data.symbolic) && (
        <view class="items-center gap-3">
          <view class="grow min-w-0">{t("app-icon-reset-title")}</view>
          <Button label={t("app-icon-reset")} onClick={() => send("reset")} disabled={!!preview()} />
        </view>
      )}
    </view>
  );
}

function Locations({ data, send }: { data: Places; send: Send }) {
  const [readOnly, setReadOnly] = createSignal(true);
  const [giving, setGiving] = createSignal(false);
  const driveName = (drive: Drive) => drive.label || t("app-places-drive-unnamed", { size: size(drive.size) });
  const row = (label: string, action: string, detail: object, extra: string) => (
    <view class="items-center gap-3 py-1">
      <view class="grow min-w-0 gap-1 flex-col">
        <view class="truncate">{label}</view>
        {extra && <view class="text-body text-muted">{extra}</view>}
      </view>
      <Button label={t("app-places-remove")} disabled={!!preview()} onClick={() => send(action, detail)} />
    </view>
  );
  return () =>
    giving() ? (
      <view class="flex-col gap-3">
        <view class="items-center">
          <view class="grow">{t("app-places-read-only-switch")}</view>
          <Switch checked={readOnly} label={t("app-places-read-only-switch")} onChange={setReadOnly} />
        </view>
        {data.available.error ? (
          <view class="text-muted">{data.available.error}</view>
        ) : data.available.data?.length ? (
          data.available.data.map((drive) => (
            <view class="items-center gap-2">
              <view class="grow truncate">{driveName(drive)}</view>
              <Button
                label={t("store-give")}
                disabled={!!preview()}
                onClick={() => send("give", { ...drive, readOnly: readOnly() })}
              />
            </view>
          ))
        ) : (
          <view class="text-muted">{t("app-places-no-drives")}</view>
        )}
        <view>
          <Button label={t("ui-dialog-cancel")} onClick={() => setGiving(false)} />
        </view>
      </view>
    ) : (
      <view class="flex-col gap-3">
        <view class="items-center">
          <view class="font-semibold grow">{t("app-places-drives")}</view>
          <Button label={t("app-places-give-drive")} disabled={!!preview()} onClick={() => setGiving(true)} />
        </view>
        <view class="text-body text-muted">{t("app-places-drives-description")}</view>
        {data.drives.map((drive) =>
          row(
            driveName(drive),
            "take",
            drive,
            [drive.readOnly ? t("app-places-read-only") : "", !drive.pluggedIn ? t("app-places-unplugged") : ""]
              .filter(Boolean)
              .join(" · "),
          ),
        )}
        <view class="items-center">
          <view class="font-semibold grow">{t("app-places-folders")}</view>
          <Button
            label={t("app-places-add-folder")}
            disabled={!!preview()}
            onClick={() => send("pick", { title: t("app-places-choose-folder") })}
          />
        </view>
        <view class="text-body text-muted">{t("app-places-folders-description")}</view>
        {data.folders.map((folder) => row(folder.path, "remove", folder, folder.readOnly ? t("app-places-read-only") : ""))}
      </view>
    );
}

export function OptionsDialog() {
  const target = active();
  if (!target) return null;
  const { key, name } = target;
  const [pending, wait] = createSignal("");
  const busy = () => !!pending();
  const [restart, offerRestart] = createSignal(false);
  const [value, setValue] = createSignal<Launcher | Places | Services | null>(null);
  const [error, fail] = createSignal("");
  const send: Send = (action, detail) => {
    if (untrack(busy)) return;
    wait(action ?? "loading");
    fail("");
    post("schelf.options", { ...detail, key, action });
  };
  const last = untrack(reply);
  createEffect(() => {
    const response = reply();
    if (!response || response === last || response.key !== key) return;
    if (response.data) {
      setValue(response.data);
      if ("restart" in response.data && response.data.restart !== null) offerRestart(response.data.restart);
    }
    fail(response.error ?? "");
    wait("");
  });
  send();
  const close = () => {
    if (!busy()) choose(null);
  };
  return (
    <Dialog
      title={
        key.startsWith("services/")
          ? t("app-services-title", { name })
          : key.startsWith("launcher/")
            ? t("app-name-and-icon")
            : t("app-places-title", { name })
      }
      onClose={close}
    >
      {() => {
        const data = value();
        if (busy() && pending() !== "restart")
          return (
            <view class="justify-center h-20">
              <Spinner />
            </view>
          );
        if (!data)
          return (
            <view>
              <Button label={t("discover-try-again")} onClick={() => send()} />
            </view>
          );
        if ("services" in data)
          return (
            <view class="h-[200px]">
              <Scroll>
                <view class="flex-col gap-2">
                  {data.services.map(({ unit, on }) => (
                    <view class="h-11 items-center gap-3">
                      <view class="grow min-w-0 truncate">{unit}</view>
                      {preview() ? (
                        <view class="text-muted">{t(on ? "store-on" : "store-off")}</view>
                      ) : (
                        <Switch label={unit} checked={on} onChange={(enabled) => send("service", { unit, on: enabled })} />
                      )}
                    </view>
                  ))}
                </view>
              </Scroll>
            </view>
          );
        if ("own" in data) return <Customize data={data} send={send} />;
        return (
          <view class="h-[306px]">
            <Scroll>
              <Locations data={data} send={send} />
            </Scroll>
          </view>
        );
      }}
      {() =>
        restart() && (
          <view class="items-center gap-3">
            <view class="grow w-0 text-body text-muted">{t("app-restart-description")}</view>
            <Button
              primary
              label={t("app-restart-named", { name })}
              busy={() => pending() === "restart"}
              disabled={busy}
              onClick={() => send("restart")}
            />
          </view>
        )
      }
      {() => error() && <view class="text-muted text-body">{error()}</view>}
    </Dialog>
  );
}
