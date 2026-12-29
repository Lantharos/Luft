import { Pairs } from "../visual/pairs";
import { tint } from "../visual/tints";
import { more } from "../sections/dashboard";
import { createEffect, createSignal, feed, untrack, type Child } from "@lantharos/adler";
import { Button, Dialog, Icon, IconButton, Switch, TextField, Spinner, t, percentPoints } from "@luft/porcelain";
import type { Bluetooth, BluetoothDevice, PairingRequest, WindowsDevice } from "../../src/lib/bindings";
import { Group, heading, row } from "../controls";
import { empty, computer, dialog, setDialog, info, picker, navigation } from "../sections/shared";
import { Action, close, confirm, loading, run } from "./common";

function pairing(request: PairingRequest) {
  const { id, name, kind, code, device } = request;
  const [value, set] = createSignal("");
  const title = t("settings-bluetooth-request-" + kind, { name: name || t("settings-bluetooth-request-unnamed") });
  const respond = (ok: boolean) => {
    if (kind === "display") {
      if (!ok) run("cancel", device);
    } else run("answer", { id, value: ok ? value().trim() : null });
    close();
  };
  const ready = () => (kind === "passkey" ? /^\d{1,6}$/.test(value().trim()) : kind !== "pin" || !!value().trim());
  return (
    <Dialog
      title={title}
      onClose={() => respond(false)}
      actions={
        <Button
          primary
          label={t("settings-bluetooth-" + (kind === "display" ? "done" : kind === "authorize" ? "allow" : "pair"))}
          disabled={() => !ready()}
          onClick={() => respond(true)}
        />
      }
    >
      {code && <view class="justify-center text-[29px] font-semibold py-4">{code}</view>}
      {(kind === "pin" || kind === "passkey") && (
        <TextField label={title} value={value} autoFocus onChange={set} onSubmit={() => ready() && respond(true)} />
      )}
    </Dialog>
  );
}

function details(device: BluetoothDevice) {
  const { path, name, kind, address, battery } = device;
  const [trusted, set] = createSignal(device.trusted);
  setDialog(() => () => (
    <Dialog
      title={name}
      onClose={close}
      actions={
        <Button
          label={t("settings-bluetooth-forget")}
          onClick={() =>
            confirm(t("settings-bluetooth-forget-confirm", { name }), address, t("settings-bluetooth-forget"), "forget", path)
          }
        />
      }
    >
      <view class="flex-col">
        {info("settings-bluetooth-type", t("settings-bluetooth-kind-" + kind))}
        {info("settings-bluetooth-address", address)}
        {battery !== null && info("settings-bluetooth-battery", percentPoints(battery))}
        {row(
          t("settings-bluetooth-autoconnect"),
          <Switch
            checked={trusted}
            label={t("settings-bluetooth-autoconnect")}
            onChange={(next) => run("trust", { device: path, trusted: next }, () => set(next))}
          />,
        )}
      </view>
    </Dialog>
  ));
}

export function BluetoothPage() {
  const state = feed<Bluetooth | null>("settings.bluetooth");
  const request = feed<PairingRequest | null>("settings.pairing");
  const windows = feed<WindowsDevice[]>("settings.windows");
  const [imported, setImported] = createSignal(false);
  let active: (() => Child) | undefined;
  createEffect(() => {
    const next = request();
    untrack(() => {
      if (next) {
        active = () => pairing(next);
        setDialog(() => active!);
      } else if (active && dialog() === active) close();
    });
  });
  const preview = computer().preview;
  const item = (device: BluetoothDevice, paired: boolean, powered = true) => {
    const { kind, name, path, battery, connected } = device;
    const icons: Record<string, string> = {
      gamepad: "gamepad-2",
      phone: "smartphone",
      computer: "laptop",
      display: "monitor",
      other: "bluetooth",
    };
    const op = paired ? (connected ? "disconnect" : "connect") : "pair";
    if (paired) {
      const [busy, setBusy] = createSignal(false);
      const toggle = () => {
        if (!powered || preview || busy()) return;
        setBusy(true);
        run(op, path, undefined, () => setBusy(false));
      };
      const label = name || device.address;
      return (
        <view
          class="grow w-0 h-[68px] rounded-[16px] bg-raised hover:bg-hover items-center gap-1.5 pr-2.5"
          style={{ minWidth: 208 }}
        >
          <view
            class="grow min-w-0 h-full pl-3.5 gap-3 items-center"
            style={{ opacity: powered ? 1 : 0.45 }}
            accessibility={() => ({
              role: "button",
              label: label + " " + t("settings-bluetooth-" + op),
              disabled: preview || !powered || busy(),
            })}
            onClick={toggle}
          >
            <view
              class="size-9 shrink-0 rounded-[11px] items-center justify-center"
              style={() => ({ background: tint(connected ? "connections" : "system") })}
            >
              <Icon name={icons[kind] ?? kind} size={20} color="#ffffff" />
            </view>
            <view class="flex-col gap-0.5 min-w-0 grow">
              <view class="truncate text-sm font-medium">{label}</view>
              {connected && (
                <view class="truncate text-[12.5px] text-muted">
                  {battery === null
                    ? t("settings-bluetooth-connected")
                    : t("settings-bluetooth-connected-battery", { battery: percentPoints(battery) })}
                </view>
              )}
            </view>
          </view>
          {() => busy() && <Spinner />}
          {!preview && <IconButton icon="info" label={t("settings-bluetooth-details")} onClick={() => details(device)} />}
        </view>
      );
    }
    return (
      <view class="items-center gap-3 pl-2 h-[58px]">
        <Icon name={icons[kind] ?? kind} size={18} />
        <view class="grow min-w-0 truncate">{name || device.address}</view>
        {battery !== null && <view class="text-sm text-muted">{percentPoints(battery)}</view>}
        {!preview && (
          <Action
            label={t("settings-bluetooth-" + op)}
            op={op}
            data={() => path}
            done={() => {
              if (active && dialog() === active) close();
            }}
          />
        )}
      </view>
    );
  };
  return () => {
    const data = state();
    if (data === undefined) return loading();
    if (!data?.adapter)
      return empty("bluetooth", data?.hardwareBlocked ? "settings-bluetooth-hardware-off" : "settings-bluetooth-missing");
    const a = data.adapter;
    const duration = (s: number) =>
      s ? t("settings-bluetooth-visible-for", { minutes: s / 60 }) : t("settings-bluetooth-visible-until-off");
    return (
      <>
        <view class="items-center gap-5 p-5 rounded-[22px] bg-raised">
          <view
            class="size-[58px] shrink-0 items-center justify-center rounded-[16px]"
            style={() => ({ background: tint("connections") })}
          >
            <Icon name="bluetooth" size={30} color="#ffffff" />
          </view>
          <view class="grow min-w-0 flex-col gap-0.5">
            <view class="truncate text-[22px] font-semibold">{t("settings-page-bluetooth")}</view>
            {(data.hardwareBlocked || a.discoverable) && (
              <view class="truncate text-sm text-muted">
                {data.hardwareBlocked
                  ? t("settings-bluetooth-hardware-off")
                  : t("settings-bluetooth-visible-as", { name: a.name })}
              </view>
            )}
          </view>
          {!preview && !data.hardwareBlocked && (
            <Switch label={t("settings-page-bluetooth")} checked={a.powered} onChange={(on) => run("power", on)} />
          )}
        </view>
        {!!data.paired.length && heading("settings-bluetooth-paired")}
        <Pairs>{data.paired.map((d) => item(d, true, a.powered))}</Pairs>
        {a.powered && (
          <>
            {heading("settings-bluetooth-nearby", a.discovering && <Spinner />)}
            {!!data.nearby.length && <Group>{data.nearby.map((d) => item(d, false))}</Group>}
            {!preview &&
              more("settings-bluetooth-more", () => (
                <view class="flex-col">
                  {() => {
                    const adapter = state()?.adapter;
                    if (!adapter?.powered) return;
                    return (
                      <Group>
                        {row(
                          t("settings-bluetooth-visible"),
                          <Switch
                            label={t("settings-bluetooth-visible")}
                            checked={adapter.discoverable}
                            onChange={(visible) => run("visible", { visible, timeout: adapter.discoverableTimeout })}
                          />,
                        )}
                        {adapter.discoverable &&
                          picker(
                            t("settings-bluetooth-visible-duration"),
                            [120, 300, 600, 0].map((id) => ({ id, label: duration(id) })),
                            () => adapter.discoverableTimeout,
                            (timeout) => run("visible", { visible: true, timeout }),
                          )}
                      </Group>
                    );
                  }}
                </view>
              ))}
            {!preview && !!windows()?.length && !imported() && (
              <Group spaced>
                {navigation(t("settings-bluetooth-windows"), "laptop", () =>
                  setDialog(() => () => (
                    <Dialog
                      title={t("settings-bluetooth-windows")}
                      onClose={close}
                      actions={
                        <Action
                          primary
                          label={t("settings-bluetooth-pair")}
                          op="import"
                          done={() => {
                            setImported(true);
                            close();
                          }}
                        />
                      }
                    >
                      <view>
                        {windows()
                          ?.map((w) => w.name || w.device)
                          .join(", ")}
                      </view>
                    </Dialog>
                  )),
                )}
              </Group>
            )}
          </>
        )}
      </>
    );
  };
}
