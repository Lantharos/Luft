import { batch, createSignal } from "@lantharos/adler";
import { IconButton, Spinner, TextField, t } from "@luft/porcelain";
import type { Profile, Security, Wireless } from "../../../src/lib/bindings";
import { macChoice } from "../../../src/lib/panels/connections/network/connection/profile";
import { row } from "../../controls";
import { dropdown } from "../../devices/dropdown";
import { dialog } from "../../sections/shared";
import { field, run } from "../common";
import { enterprise, minimumPassword, securityChoice } from "./wifi";

export function linkSettings(profile: Profile) {
  const wifi = profile.kind === "wifi";
  const label = t(wifi ? "settings-network-private-address" : "settings-network-hardware-address");
  const original = macChoice(profile.kind, profile.mac);
  const [mode, setMode] = createSignal(original);
  const mac = field("settings-network-hardware-address", original === "custom" ? profile.mac : "");
  const mtu = field("settings-network-mtu", profile.mtu ? String(profile.mtu) : "");
  const options: { id: typeof original; label: string }[] = [
    { id: "random", label: t("settings-network-mac-random") },
    { id: "stable", label: t("settings-network-mac-stable") },
    { id: "builtin", label: t(wifi ? "settings-network-mac-private-off" : "settings-network-mac-builtin") },
  ];
  if (!wifi) options.push({ id: "custom", label: t("settings-network-mac-custom") });
  const address = () => {
    const choice = mode();
    if (choice === "custom") return mac.get().trim();
    if (choice === original) return profile.mac;
    return choice === "builtin" ? "permanent" : choice;
  };
  const badMac = () => mode() === "custom" && !/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(address());
  const badMtu = () =>
    mtu.get() !== "" && (!/^\d+$/.test(mtu.get()) || Number(mtu.get()) < 576 || Number(mtu.get()) > 9000);
  return {
    valid: () => !badMac() && !badMtu(),
    data: () => ({ mac: address(), mtu: Number(mtu.get()) }),
    render: () => (
      <>
        {row(label, <view class="w-[280px] min-w-0">{dropdown(label, options, mode, setMode, true, 280)}</view>)}
        {() => mode() === "custom" && mac.render()}
        {() => badMac() && <view class="text-muted text-sm">{t("settings-network-error-mac")}</view>}
        {mtu.render()}
        {() =>
          badMtu() && (
            <view class="text-muted text-sm">{t("settings-network-error-mtu", { lowest: 576, highest: 9000 })}</view>
          )
        }
      </>
    ),
  };
}

export function wifiSettings(path: string, original: Wireless) {
  const choices: Security[] = ["open", "psk", "sae", "enterprise"];
  if (!choices.includes(original.security)) choices.push(original.security);
  const [security, setSecurity] = createSignal(original.security);
  const [shown, show] = createSignal(false);
  const [waiting, wait] = createSignal(false);
  const [problem, report] = createSignal("");
  const [draft, edit] = createSignal("");
  const [saved, remember] = createSignal("");
  const eap = enterprise(original.enterprise ?? undefined, () => change(security()));
  const protectedNetwork = () => security() !== "open" && security() !== "owe";
  const originalMode = () =>
    security() === original.security &&
    (security() !== "enterprise" || eap.tls() === (original.enterprise?.method === "tls"));
  const label = () =>
    t(security() === "enterprise" && eap.tls() ? "settings-network-private-key-password" : "settings-network-password");
  const minimum = () => minimumPassword(security(), eap.tls());
  const needsPassword = () => protectedNetwork() && !originalMode() && minimum() > 0;
  const invalid = () => (needsPassword() || !!draft()) && draft().length < minimum();
  let request = 0;
  function change(value: Security) {
    request++;
    batch(() => {
      show(false);
      wait(false);
      edit("");
      remember("");
      report("");
      setSecurity(value);
    });
  }
  function reveal() {
    if (shown()) {
      show(false);
      remember("");
      return;
    }
    if (draft() || !originalMode()) return show(true);
    const id = ++request;
    const owner = dialog();
    const current = () => id === request && owner === dialog() && originalMode() && !draft();
    wait(true);
    report("");
    run<string | null>(
      "profileSecret",
      path,
      (secret) => {
        if (current()) {
          remember(secret ?? "");
          show(true);
        }
      },
      () => {
        if (id === request) wait(false);
      },
      (error) => {
        if (current()) report(error);
      },
    );
  }
  return {
    valid: () => !waiting() && !invalid() && (security() !== "enterprise" || !!eap.valid()),
    data: () => ({ security: security(), enterprise: security() === "enterprise" ? eap.data() : null }),
    secret: () => (protectedNetwork() && draft()) || null,
    render: () => (
      <>
        {securityChoice(choices, security, change)}
        {() => security() === "enterprise" && eap.render()}
        {() =>
          protectedNetwork() && (
            <view class="flex-col gap-1">
              <view class="text-sm text-muted">{label}</view>
              <view class="items-center gap-2">
                {() => (
                  <TextField
                    label={label()}
                    value={() => draft() || saved()}
                    secret={!shown()}
                    placeholder={originalMode() ? t("settings-network-password-saved") : ""}
                    onChange={(value) => {
                      remember("");
                      edit(value);
                      report("");
                    }}
                  />
                )}
                {() =>
                  waiting() ? (
                    <Spinner />
                  ) : (
                    <IconButton
                      icon={shown() ? "eye-off" : "eye"}
                      label={t(shown() ? "ui-password-hide" : "ui-password-show")}
                      onClick={reveal}
                    />
                  )
                }
              </view>
              {() => problem() && <view class="text-muted text-sm">{problem}</view>}
              {() =>
                invalid() && (
                  <view class="text-sm text-muted">
                    {minimum() === 1
                      ? t("settings-network-error-password")
                      : t("settings-network-error-password-length", { count: minimum() })}
                  </view>
                )
              }
            </view>
          )
        }
      </>
    ),
  };
}
