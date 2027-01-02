import { createEffect, createSignal, onCleanup, untrack } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { Dialog, Failure, openDialog, Spinner, t, ToggleTile } from "@lantharos/kontur";
import { preview, type Response } from "../store/data.ts";
import { Customize, type Launcher } from "./launcher.tsx";
import { Locations, type Places } from "./places.tsx";
import { Restart } from "./restart.tsx";

interface Services {
  services: { unit: string; on: boolean }[];
}
type Answer = Launcher | Places | Services;
export type Send = (action?: string, detail?: object) => void;

const reply = feed<Response<Answer> & { key: string }>("schelf.options");
/** Something new each time a drive was plugged in or taken out. */
const drives = feed<[true]>("schelf.drives");

/** Opens what can be set for an app: `launcher/`, `services/` or, for a sandboxed app, its drives and folders. */
export const openOptions = (key: string, name: string) =>
  openDialog((close) => <Options subject={key} name={name} close={close} />);

function Options({ subject: key, name, close }: { subject: string; name: string; close: () => void }) {
  const [pending, wait] = createSignal("");
  const [restart, offerRestart] = createSignal(false);
  const [value, setValue] = createSignal<Answer | null>(null);
  const [error, fail] = createSignal("");
  const send: Send = (action, detail) => {
    if (untrack(pending)) return;
    wait(action ?? "loading");
    fail("");
    post(action === "restart" ? "activate:schelf.options" : "schelf.options", { ...detail, key, action });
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
  const launcher = key.startsWith("launcher/");
  const services = key.startsWith("services/");
  if (!launcher && !services) {
    let seen = untrack(drives);
    post("schelf.drives", true);
    onCleanup(() => post("schelf.drives", false));
    createEffect(() => {
      const latest = drives();
      if (latest === seen || pending()) return;
      seen = latest;
      send();
    });
  }
  const title = services ? t("app-services-title", { name }) : t(launcher ? "app-name-and-icon" : "app-places");
  return (
    <Dialog title={title} size="medium" onClose={close}>
      {() => {
        const data = value();
        if (!data)
          return pending() ? (
            <view class="justify-center py-8">
              <Spinner />
            </view>
          ) : (
            <Failure title={t("app-options-failed")} reason={error()} onRetry={() => send()} />
          );
        if ("services" in data)
          return (
            <view class="flex-col gap-2">
              {data.services.map(({ unit, on }) => (
                <ToggleTile
                  icon="settings-2"
                  label={unit}
                  checked={() => on}
                  disabled={() => !!preview() || !!pending()}
                  onChange={(enabled) => send("service", { unit, on: enabled })}
                />
              ))}
            </view>
          );
        if ("own" in data) return <Customize desktop={key.slice("launcher/".length)} data={data} send={send} />;
        return <Locations name={name} data={data} available={() => (value() as Places).available} send={send} />;
      }}
      {() => restart() && <Restart name={name} busy={() => pending() === "restart"} restart={() => send("restart")} />}
      {() => value() && error() && <view class="text-danger text-body">{error()}</view>}
    </Dialog>
  );
}
