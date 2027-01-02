import { createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import {
  Button,
  ConfirmDialog,
  Dialog,
  Empty,
  Group,
  IconButton,
  Loading,
  NavTile,
  openDialog,
  percentPoints,
  Row,
  Section,
  Sections,
  Select,
  Spinner,
  Switch,
  SwitchRow,
  t,
  TextField,
  Tiles,
  ToggleTile,
  ValueRow,
  type IconName,
} from "@lantharos/kontur";
import { createTask, run } from "../../shared/bridge";
import { Action, confirm } from "../../shared/dialogs";
import { computer } from "../../shared/system";
import type { Bluetooth, BluetoothDevice, BluetoothDeviceKind, PairingRequest, WindowsDevice } from "../types";
import { policy } from "../../shell/visibility";
import { Gathering } from "../pictures";

const icons: Record<BluetoothDeviceKind, IconName> = {
  headphones: "headphones",
  speaker: "speaker",
  mouse: "mouse",
  keyboard: "keyboard",
  gamepad: "gamepad-2",
  phone: "smartphone",
  computer: "laptop",
  tablet: "tablet",
  display: "monitor",
  printer: "printer",
  camera: "camera",
  other: "bluetooth",
};
type Adapter = NonNullable<Bluetooth["adapter"]>;
/** As many as fit around the computer. */
const MOST = 4;
/** How long BlueZ stays visible on its own, among others. */
const VISIBLE_FOR = [120, 180, 300, 600, 0];

function Pairing({ request: { id, name, kind, code, device }, close }: { request: PairingRequest; close: () => void }) {
  const [value, set] = createSignal("");
  const who = { name: name || t("settings-bluetooth-request-unnamed") };
  const title = t("settings-bluetooth-request-" + kind, who);
  const respond = (ok: boolean) => {
    if (kind !== "display") run("answer", { id, value: ok ? value().trim() : null });
    else if (!ok) run("cancel", device);
    close();
  };
  const typed = kind === "pin" || kind === "passkey";
  const ready = () => (kind === "passkey" ? /^\d{1,6}$/.test(value().trim()) : !typed || !!value().trim());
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
      <view class="text-body text-muted">{t(`settings-bluetooth-request-${kind}.description`, who)}</view>
      {code && <view class="justify-center text-page font-semibold tabular-nums py-2">{code}</view>}
      {typed && (
        <TextField
          autoFocus
          label={title}
          placeholder=""
          value={value}
          onChange={set}
          onSubmit={() => ready() && respond(true)}
        />
      )}
    </Dialog>
  );
}

function Details({ device, close }: { device: BluetoothDevice; close: () => void }) {
  const { path, name, kind, address, battery } = device;
  const [trusted, trust] = createSignal(device.trusted);
  const forget = () =>
    confirm({
      title: t("settings-bluetooth-forget-confirm", { name }),
      detail: t("settings-bluetooth-forget-confirm.description"),
      confirm: t("settings-bluetooth-forget"),
      op: "forget",
      data: path,
      done: close,
    });
  return (
    <Dialog
      title={name || address}
      size="medium"
      onClose={close}
      actions={
        <>
          <Button destructive label={t("settings-bluetooth-forget")} onClick={forget} />
          <Button primary label={t("settings-bluetooth-done")} onClick={close} />
        </>
      }
    >
      <Group>
        <SwitchRow
          label={t("settings-bluetooth-autoconnect")}
          checked={trusted}
          onChange={(next) => run("trust", { device: path, trusted: next }, () => trust(next))}
        />
        <ValueRow label={t("settings-bluetooth-type")} value={t("settings-bluetooth-kind-" + kind)} />
        {battery !== null && <ValueRow label={t("settings-bluetooth-battery")} value={percentPoints(battery)} />}
        <ValueRow label={t("settings-bluetooth-address")} value={address} />
      </Group>
    </Dialog>
  );
}

function Paired({ device, powered }: { device: BluetoothDevice; powered: boolean }) {
  const { kind, name, path, battery, connected, address } = device;
  const { busy, start } = createTask();
  const { preview } = computer();
  return (
    <ToggleTile
      tall
      icon={icons[kind]}
      label={name || address}
      detail={connected && t("settings-bluetooth-connected")}
      checked={() => connected}
      disabled={() => !powered || preview || busy()}
      onChange={() => start(connected ? "disconnect" : "connect", path)}
      action={
        <>
          {connected && battery !== null && (
            <view class="text-body font-medium tabular-nums pr-1">{percentPoints(battery)}</view>
          )}
          {() => busy() && <Spinner />}
          {!preview && (
            <IconButton
              icon="settings"
              label={t("settings-bluetooth-details")}
              onClick={() => openDialog((close) => <Details device={device} close={close} />)}
            />
          )}
        </>
      }
    />
  );
}

function Nearby({ device: { kind, name, address, path, battery } }: { device: BluetoothDevice }) {
  return (
    <Row icon={icons[kind]} label={name || address} detail={battery !== null && percentPoints(battery)}>
      {!computer().preview && <Action label={t("settings-bluetooth-pair")} op="pair" data={() => path} />}
    </Row>
  );
}

function FromWindows() {
  const devices = feed<WindowsDevice[]>("settings.windows");
  const [imported, done] = createSignal(false);
  const names = () => (devices() ?? []).map(({ name, device }) => name || device).join(", ");
  const bring = () =>
    openDialog((close) => {
      const { busy, start } = createTask();
      return (
        <ConfirmDialog
          title={t("settings-bluetooth-windows")}
          detail={names()}
          confirm={t("settings-bluetooth-pair")}
          destructive={false}
          busy={busy}
          onClose={close}
          onConfirm={() =>
            start("import", undefined, () => {
              done(true);
              close();
            })
          }
        />
      );
    });
  return () =>
    !computer().preview &&
    !!devices()?.length &&
    !imported() && <NavTile icon="laptop" label={t("settings-bluetooth-windows")} onClick={bring} />;
}

function Visibility({ adapter, discoverable }: { adapter: () => Adapter; discoverable: () => boolean }) {
  const timeout = () => adapter().discoverableTimeout;
  const offered = () => [...new Set([...VISIBLE_FOR, timeout()])].sort((a, b) => (a || Infinity) - (b || Infinity));
  const lasting = (seconds: number) =>
    seconds
      ? t("settings-bluetooth-visible-for", { minutes: seconds / 60 })
      : t("settings-bluetooth-visible-until-off");
  return (
    <ToggleTile
      icon="eye"
      label={t("settings-bluetooth-visible")}
      detail={t("settings-bluetooth-visible.description")}
      checked={discoverable}
      onChange={(visible) => run("visible", { visible, timeout: timeout() })}
      extra={() => (
        <Select
          label={t("settings-bluetooth-visible-duration")}
          value={timeout}
          options={offered().map((seconds) => [seconds, lasting(seconds)] as const)}
          onChange={(timeout) => run("visible", { visible: true, timeout })}
        />
      )}
    />
  );
}

export function BluetoothPage() {
  const state = feed<Bluetooth | null>("settings.bluetooth");
  const request = feed<PairingRequest | null>("settings.pairing");
  const { preview } = computer();
  let dismiss: (() => void) | undefined;
  createEffect(() => {
    const next = request();
    untrack(() => {
      dismiss?.();
      dismiss = next ? openDialog((close) => <Pairing request={next} close={close} />) : undefined;
    });
  });
  createEffect(() => {
    const shown = request();
    if (shown?.kind === "display" && state()?.paired.some(({ path }) => path === shown.device)) dismiss?.();
  });
  const adapter = createMemo(() => state()?.adapter);
  const present = createMemo(() => (state() === undefined ? undefined : !!adapter()));
  const powered = createMemo(() => !!adapter()?.powered);
  const discoverable = createMemo(() => !!adapter()?.discoverable);
  const blocked = createMemo(() => !!state()?.hardwareBlocked);
  const joined = createMemo<IconName[]>(() => {
    const devices = state()?.paired.filter(({ connected }) => connected) ?? [];
    return devices.length ? devices.slice(0, MOST).map(({ kind }) => icons[kind]) : ["smartphone", "headphones"];
  });
  const off = t("settings-bluetooth-hardware-off");
  return () => {
    if (!policy()!.devices.bluetooth) return <Empty icon="bluetooth" title={t("ui-row-managed")} />;
    if (present() === undefined) return <Loading label={t("settings-page-bluetooth")} />;
    if (!present()) return () => <Empty icon="bluetooth" title={blocked() ? off : t("settings-bluetooth-missing")} />;
    return (
      <Sections>
        <view class="flex-col items-center gap-2 pt-2">
          <Gathering on={powered} icons={joined} />
          <view class="items-center gap-3">
            <view class="text-page font-semibold">{() => adapter()?.name}</view>
            {() =>
              !preview &&
              !blocked() && (
                <Switch label={t("settings-page-bluetooth")} checked={powered} onChange={(on) => run("power", on)} />
              )
            }
          </view>
          {() => blocked() && <view class="text-body text-muted">{off}</view>}
        </view>
        {() => {
          const paired = state()!.paired;
          return (
            paired.length > 0 && (
              <Section title={t("settings-bluetooth-paired")}>
                <Tiles columns={3} narrowest={200}>
                  {paired.map((device) => (
                    <Paired device={device} powered={powered()} />
                  ))}
                </Tiles>
              </Section>
            )
          );
        }}
        {() =>
          powered() && (
            <Section title={t("settings-bluetooth-nearby")} action={() => adapter()?.discovering && <Spinner />}>
              <Group>
                {() => {
                  const nearby = state()?.nearby ?? [];
                  if (nearby.length) return nearby.map((device) => <Nearby device={device} />);
                  return (
                    <Row
                      icon="bluetooth"
                      label={t("settings-bluetooth-searching")}
                      detail={t("settings-bluetooth-searching.description")}
                    />
                  );
                }}
              </Group>
            </Section>
          )
        }
        {() =>
          powered() && (
            <view class="flex-col gap-2">
              {!preview && <Visibility adapter={() => adapter()!} discoverable={discoverable} />}
              <FromWindows />
            </view>
          )
        }
      </Sections>
    );
  };
}
