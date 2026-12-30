import type { Navigation } from "../pages";
import { more } from "../sections/dashboard";
import { valueCard } from "../devices/tiles";
import { duration } from "../devices/power";
import { tile, toggleTile } from "../visual/choices";
import { tint } from "../visual/tints";
import { dropdown } from "../devices/dropdown";
import { NavGrid } from "../visual/navigation";
import { createSignal, feed, type Child } from "@lantharos/adler";
import { Button, Dialog, Icon, Spinner, Switch, t, formats } from "@luft/porcelain";
import type {
  CrashReportsState,
  Keyring,
  RemoteLogin,
  Shared,
  Trust,
  UsbMode,
  UsbProtection,
} from "../../src/lib/bindings";
import { adjust, change, Group, heading, read, row, section, toggle } from "../controls";
import { chooseOption, empty, computer, info, jump, picker, setDialog } from "../sections/shared";
import { Action, close, confirm, loading, run } from "../connections/common";

function protectionSummary({ disk, startup, secureBoot }: Trust): [string, string] | undefined {
  if (startup.withoutKey)
    return [
      "settings-security-secure-boot-unfinished",
      disk.encrypted ? "settings-secure-boot-without-key" : "settings-secure-boot-without-key-unencrypted",
    ];
  if (!disk.device) return;
  if (!disk.encrypted) return ["settings-security-could-be-safer", "settings-security-not-encrypted-description"];
  if (disk.secureBootChanged)
    return ["settings-encryption-starts-differently", "settings-security-starts-differently-description"];
  if (disk.tpmRefused)
    return ["settings-security-needed-recovery-key", "settings-security-needed-recovery-key-description"];
  if (secureBoot === "off")
    return ["settings-security-could-be-safer", "settings-security-secure-boot-off-description"];
  return [
    "settings-security-protected",
    secureBoot === "on" ? "settings-security-encrypted-secure-boot" : "settings-security-encrypted",
  ];
}

function Safety() {
  const state = feed<{ trust?: Trust }>("settings.trust");
  return () => {
    const trust = state()?.trust;
    const summary = trust && protectionSummary(trust);
    if (!summary) return;
    const [title, message] = summary;
    return (
      <view class="items-center gap-5 p-5 mb-3 rounded-[22px] bg-raised">
        <view
          class="size-[58px] items-center justify-center rounded-[18px]"
          style={() => ({ background: tint(title === "settings-security-protected" ? "home" : "protection") })}
        >
          <Icon
            color="#ffffff"
            name={title === "settings-security-protected" ? "shield-check" : "shield-alert"}
            size={34}
          />
        </view>
        <view class="grow min-w-0 flex-col gap-1">
          <view class="text-[22px] font-semibold">{t(title)}</view>
          <view class="text-sm text-muted">{t(message)}</view>
        </view>
      </view>
    );
  };
}

export const timestamp = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(formats, { dateStyle: "medium", timeStyle: "short" });
export function ask(title: string, description: string, label: string, op: string, data: unknown) {
  setDialog(() => () => (
    <Dialog
      title={t(title)}
      onClose={close}
      actions={<Action label={t(label)} op={op} data={() => data} primary done={close} />}
    >
      <view class="text-sm text-muted">{t(description)}</view>
    </Dialog>
  ));
}
export function control(
  label: string,
  checked: boolean,
  op: string,
  prepare: (on: boolean) => unknown = (on) => on,
  warn?: () => void,
  description?: string,
) {
  const [busy, setBusy] = createSignal(false);
  return row(
    label,
    () =>
      busy() ? (
        <Spinner />
      ) : (
        <Switch
          label={label}
          checked={checked}
          onChange={(on) => {
            if (on && warn) return warn();
            setBusy(true);
            run(op, prepare(on), undefined, () => setBusy(false));
          }}
        />
      ),
    description,
  );
}
export function note(text: Child) {
  return <view class="text-sm text-muted">{text}</view>;
}

function shared(item: Shared) {
  const app = item.app?.name || item.program?.split("/").at(-1) || t("settings-sharing-unknown-app");
  const revoke = () =>
    confirm(
      t("settings-sharing-revoke-title", { app }),
      t(item.active ? "settings-sharing-revoke-active" : "settings-sharing-revoke-description"),
      t("settings-sharing-revoke"),
      "revoke",
      { id: item.id },
    );
  const details = [
    t("settings-sharing-can-" + item.kind),
    item.active
      ? t("settings-sharing-active")
      : item.since && t("settings-sharing-allowed-since", { when: timestamp(item.since) }),
  ].filter(Boolean);
  return (
    <view class="gap-3 items-center py-3">
      {item.app?.icon ? (
        <image class="size-8 shrink-0" src={item.app.icon} fit="contain" />
      ) : (
        <view class="size-8 shrink-0 items-center justify-center rounded-[10px] bg-hover">
          <Icon name={item.kind === "windows-private" ? "app-window" : "monitor-up"} size={18} />
        </view>
      )}
      <view class="grow min-w-0 flex-col gap-1">
        <view class="font-medium text-[15px] truncate">{app}</view>
        {note(details.join(" · "))}
      </view>
      <Button label={t("settings-sharing-revoke")} onClick={revoke} />
    </view>
  );
}

export function Sharing() {
  const data = feed<Shared[] | null>("settings.sharing"),
    tandem = feed<boolean | null>("settings.tandem");
  if (computer().preview) return empty("monitor-up", "settings-unavailable");
  return (
    <>
      {() => {
        const current = tandem();
        if (current == null) return;
        return (
          <Group>
            {control(
              t("settings-tandem"),
              current,
              "tandem",
              (enabled) => ({ enabled }),
              undefined,
              t("settings-tandem-description"),
            )}
          </Group>
        );
      }}
      {heading("settings-sharing-apps")}
      {() => {
        const items = data();
        if (items === undefined) return loading();
        if (!items) return empty("monitor-up", "settings-unavailable");
        return items.length ? <Group>{items.map(shared)}</Group> : empty("monitor-up", "settings-sharing-empty");
      }}
    </>
  );
}

function contents() {
  setDialog(() => () => (
    <Dialog title={t("settings-crash-reports-contents")} onClose={close}>
      {["program", "failure", "stack", "system", "install"].map((key) =>
        note(t("settings-crash-reports-holds-" + key)),
      )}
      <view class="text-sm font-medium">{t("settings-crash-reports-never-holds")}</view>
    </Dialog>
  ));
}

type PrivacyState = { managed: string | null; reports: CrashReportsState | null; developer: boolean | null };
function reports({ managed, reports, developer }: PrivacyState) {
  const choose = (choice: string) => run("reports", { choice });
  const options = ["ask", "always", "never"].map((id) => ({ id, label: t("settings-crash-reports-" + id) }));
  const reset = () =>
    confirm(
      t("settings-crash-reports-reset-title"),
      t("settings-crash-reports-reset-description"),
      t("settings-crash-reports-reset"),
      "resetReports",
      undefined,
    );
  return (
    <>
      {heading("settings-crash-reports")}
      <Group>
        {reports?.available ? (
          <>
            {managed
              ? info("settings-crash-reports-send", t("settings-crash-reports-" + managed))
              : picker(t("settings-crash-reports-send"), options, () => reports.choice, choose)}
            {jump(t("settings-crash-reports-contents"), contents)}
            {row(
              t("settings-crash-reports-install"),
              <Button label={t("settings-crash-reports-reset")} onClick={reset} />,
            )}
          </>
        ) : (
          note(t("settings-crash-reports-unavailable"))
        )}
      </Group>
      {developer !== null && (
        <Group spaced>
          {control(
            t("settings-developer-tools"),
            developer,
            "developer",
            (on) => ({ on }),
            () =>
              ask(
                "settings-developer-tools-title",
                "settings-developer-tools-warning",
                "settings-protection-turn-on",
                "developer",
                { on: true },
              ),
          )}
        </Group>
      )}
    </>
  );
}

function UsbControls() {
  const data = feed<UsbProtection | null>("settings.usb"),
    managed = feed<boolean>("settings.usb.managed");
  const modes: UsbMode[] = ["off", "while-locked", "no-drives", "known-only"];
  const choose = (mode: UsbMode) => {
    if (mode === "off")
      return confirm(
        t("settings-usb-turn-off-title"),
        t("settings-usb-turn-off-warning"),
        t("settings-usb-turn-off"),
        "usbMode",
        mode,
      );
    if (mode === "known-only")
      return ask(
        "settings-usb-known-only-title",
        "settings-usb-known-only-warning",
        "settings-usb-known-only-confirm",
        "usbMode",
        mode,
      );
    run("usbMode", mode);
  };
  return () => {
    const state = data();
    if (!state || computer().preview) return;
    const { mode, trusted, waiting } = state;
    return (
      <>
        <Group spaced>
          <view class="items-center gap-4 py-3">
            <view class="flex-col grow min-w-0 gap-1">
              <view class="text-[15px] font-medium">{t("settings-usb-mode")}</view>
              {note(t(managed() ? "ui-row-managed" : "settings-usb-mode-" + mode + "-description"))}
            </view>
            {managed() ? (
              note(t("settings-usb-mode-" + mode))
            ) : (
              <view class="w-[208px] shrink-0">
                {dropdown(
                  t("settings-usb-mode"),
                  modes.map((id) => ({ id, label: t("settings-usb-mode-" + id) })),
                  () => mode,
                  choose,
                  true,
                  234,
                )}
              </view>
            )}
          </view>
        </Group>
        {waiting.length > 0 && (
          <>
            <view class="pt-5 pb-2.5 pl-1.5 text-[17px] font-semibold">
              {t("settings-usb-waiting-count", { count: waiting.length })}
            </view>
            <Group>
              {waiting.map(({ name, id }) =>
                row(name, <Action primary op="allowUsb" data={() => id} label={t("settings-usb-allow")} />),
              )}
            </Group>
          </>
        )}
        {(trusted.length > 0 || mode === "known-only") && (
          <>
            {heading("settings-usb-trusted")}
            <Group>
              <view class="py-3">{note(t("settings-usb-trusted-hint"))}</view>
              {trusted.length ? (
                trusted.map(({ name, id }) =>
                  row(name, <Action op="forgetUsb" data={() => id} label={t("settings-usb-forget")} />),
                )
              ) : (
                <view class="pb-3">{note(t("settings-usb-trusted-none"))}</view>
              )}
            </Group>
          </>
        )}
      </>
    );
  };
}

function privacyDetails() {
  const data = feed<PrivacyState | null>("settings.privacy");
  const age = () => read<number>("privacy.recent-files-max-age");
  const days = (days: number) =>
    days === -1
      ? t("settings-privacy-keep-forever")
      : new Intl.NumberFormat(formats, { style: "unit", unit: "day", unitDisplay: "long" }).format(days);
  const clear = () =>
    confirm(
      t("settings-privacy-clear-title"),
      t("settings-privacy-clear-description"),
      t("settings-privacy-clear"),
      "clearHistory",
      undefined,
    );
  return (
    <>
      {section("settings-privacy-online", toggle("luft.online-lookups", "settings-privacy-lookups"))}
      {() => !computer().preview && data() && reports(data()!)}
      {heading("settings-privacy-file-history")}
      <Group>
        {toggle("privacy.remember-recent-files", "settings-privacy-remember-files")}
        {() =>
          read("privacy.remember-recent-files") &&
          picker(
            t("settings-privacy-keep-history"),
            [...new Set([1, 7, 30, -1, age()])].map((id) => ({ id, label: days(id) })),
            age,
            (next) => change({ "privacy.recent-files-max-age": next }),
          )
        }
        {!computer().preview && jump(t("settings-privacy-clear-history"), clear)}
      </Group>
      {section(
        "settings-privacy-cleanup",
        toggle("privacy.remove-old-trash-files", "settings-privacy-empty-trash"),
        toggle("privacy.remove-old-temp-files", "settings-privacy-delete-temp"),
        toggle("housekeeping.remove-old-screenshots", "settings-privacy-delete-screenshots"),
        adjust("privacy.old-files-age", "settings-privacy-delete-after", 1, 365, 1, days),
      )}
      {section(
        "settings-privacy-screen-lock",
        toggle("notifications.show-in-lock-screen", "settings-lock-show-notifications"),
        () =>
          read("notifications.show-in-lock-screen") && toggle("luft.lock-screen-content", "settings-lock-show-content"),
      )}
    </>
  );
}

export function Privacy({ open, visible }: Navigation): Child {
  const trust = feed<{ trust?: Trust }>("settings.trust");
  const keyring = feed<Keyring | null>("settings.keyring");
  const remote = feed<RemoteLogin | null>("settings.remote");
  const locking = () => read<boolean>("screensaver.lock-enabled");
  const idle = () => read<number>("session.idle-delay");
  const delay = () => read<number>("screensaver.lock-delay");
  const label = (v: number) =>
    v === 0
      ? t("settings-privacy-lock-immediately")
      : v < 60
        ? new Intl.NumberFormat(formats, { style: "unit", unit: "second", unitDisplay: "long" }).format(v)
        : duration(v);
  const choose = () =>
    chooseOption(
      t("settings-privacy-lock-after"),
      [...new Set([0, 30, 60, 120, 180, 300, 1800, 3600, delay()])]
        .sort((a, b) => a - b)
        .map((id) => ({ id, label: label(id) })),
      delay,
      (v) => change({ "screensaver.lock-delay": v }),
    );
  const ids = ["encryption", "keyring", "remote", "sharing"] as const;
  return (
    <>
      {visible("encryption") && <Safety />}
      <NavGrid
        ids={ids.filter(visible)}
        open={open}
        values={{
          keyring: () => {
            const state = keyring();
            if (state === undefined) return "";
            if (state === null) return t("settings-passwords-not-running");
            if (state.locked) return t("settings-passwords-locked");
            return t(
              state.chip === "ready" && state.tpmSealed
                ? "settings-passwords-protected-chip"
                : "settings-passwords-protected",
            );
          },
          remote: () => {
            const state = remote();
            if (!state) return "";
            if (!state.enabled) return t("settings-remote-login-off");
            return t(state.publicNetworks ? "settings-remote-login-on-everywhere" : "settings-remote-login-on-home");
          },
          encryption: () => {
            const disk = trust()?.trust?.disk;
            return disk?.device ? t(disk.encrypted ? "settings-home-encrypted" : "settings-home-not-encrypted") : "";
          },
        }}
      />
      <UsbControls />
      {heading("settings-privacy-app-access")}
      <view class="gap-3 flex-wrap">
        {tile("location.enabled", "settings-apps-location", "map-pin")}
        {toggleTile(
          "settings-privacy-camera-allow",
          "camera",
          () => !read("privacy.disable-camera"),
          (on) => change({ "privacy.disable-camera": !on }),
        )}
        {toggleTile(
          "settings-privacy-microphone-allow",
          "mic",
          () => !read("privacy.disable-microphone"),
          (on) => change({ "privacy.disable-microphone": !on }),
        )}
      </view>
      {heading("settings-privacy-screen-lock")}
      <view class="gap-3 flex-wrap">
        {valueCard(
          "settings-privacy-screen-off",
          "monitor",
          () => (idle() ? duration(idle()) : t("settings-privacy-screen-off-never")),
          visible("power") ? () => open("power") : undefined,
        )}
        {tile("screensaver.lock-enabled", "settings-privacy-lock-when-off", "lock")}
        {() =>
          valueCard("settings-privacy-lock-after", "hourglass", () => label(delay()), locking() ? choose : undefined)
        }
      </view>
      {more("settings-privacy-more", privacyDetails)}
    </>
  );
}
