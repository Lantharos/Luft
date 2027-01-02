import { batch, createSignal } from "@lantharos/adler";
import { FieldRow, SelectRow, t } from "@lantharos/kontur";
import { createTask } from "../../../shared/bridge";
import type { Profile, Security, Wireless } from "../../types";
import { field } from "../../../shared/form";
import { macChoice } from "./mac";
import { enterprise, minimumPassword, SecurityRow } from "./enterprise";

const PACKET = { lowest: 576, highest: 9000 };

export function linkSettings(profile: Profile) {
  const wifi = profile.kind === "wifi";
  const original = macChoice(profile.kind, profile.mac);
  const [mode, setMode] = createSignal(original);
  const mac = field("settings-network-hardware-address", original === "custom" ? profile.mac : "", {
    check: (text) => !/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(text) && "settings-network-error-mac",
  });
  const [mtu, setMtu] = createSignal(profile.mtu ? String(profile.mtu) : "");
  const badMtu = () => {
    const size = Number(mtu());
    return mtu() !== "" && !(Number.isInteger(size) && size >= PACKET.lowest && size <= PACKET.highest);
  };
  const choices: (readonly [typeof original, string])[] = [
    ["random", t("settings-network-mac-random")],
    ["stable", t("settings-network-mac-stable")],
    ["builtin", t(wifi ? "settings-network-mac-private-off" : "settings-network-mac-builtin")],
  ];
  if (!wifi) choices.push(["custom", t("settings-network-mac-custom")]);
  const address = () => {
    const choice = mode();
    if (choice === "custom") return mac.get();
    if (choice === original) return profile.mac;
    return choice === "builtin" ? "permanent" : choice;
  };
  return {
    valid: () => (mode() !== "custom" || (!!mac.get() && mac.valid())) && !badMtu(),
    data: () => ({ mac: address(), mtu: Number(mtu()) }),
    rows: () => (
      <>
        <SelectRow
          label={t(wifi ? "settings-network-private-address" : "settings-network-hardware-address")}
          value={mode}
          options={choices}
          onChange={setMode}
        />
        {() => mode() === "custom" && mac.row()}
        <FieldRow
          label={t("settings-network-mtu")}
          value={mtu}
          onChange={setMtu}
          placeholder={t("settings-network-automatic")}
          problem={() => badMtu() && t("settings-network-error-mtu", PACKET)}
        />
      </>
    ),
  };
}

export function wifiSettings(path: string, original: Wireless) {
  const choices: Security[] = ["open", "psk", "sae", "enterprise"];
  if (!choices.includes(original.security)) choices.push(original.security);
  const [security, setSecurity] = createSignal(original.security);
  const [problem, report] = createSignal("");
  const [draft, edit] = createSignal("");
  const [saved, remember] = createSignal("");
  const { busy, start } = createTask();
  const eap = enterprise(original.enterprise ?? undefined, () => change(security()));
  const secured = () => security() !== "open" && security() !== "owe";
  const unchanged = () =>
    security() === original.security &&
    (security() !== "enterprise" || eap.tls() === (original.enterprise?.method === "tls"));
  const shortest = () => minimumPassword(security(), eap.tls());
  const required = () => secured() && !unchanged() && shortest() > 0;
  const invalid = () => (required() || !!draft()) && draft().length < shortest();
  function change(next: Security) {
    batch(() => {
      edit("");
      remember("");
      report("");
      setSecurity(next);
    });
  }
  function reveal(show: () => void) {
    if (draft() || saved() || !unchanged()) return show();
    if (busy()) return;
    const asked = security();
    start<string | null>(
      "profileSecret",
      path,
      (secret) => {
        if (security() !== asked || draft()) return;
        remember(secret ?? "");
        show();
      },
      report,
    );
  }
  const wrong = () => {
    if (problem()) return problem();
    if (!draft() || !invalid()) return;
    return shortest() === 1
      ? t("settings-network-error-password")
      : t("settings-network-error-password-length", { count: shortest() });
  };
  return {
    valid: () => !busy() && !invalid() && (security() !== "enterprise" || eap.valid()),
    data: () => ({ security: security(), enterprise: security() === "enterprise" ? eap.data() : null }),
    secret: () => (secured() && draft()) || null,
    rows: () => (
      <>
        <SecurityRow choices={choices} current={security} choose={change} />
        {() => security() === "enterprise" && eap.rows()}
        {() =>
          secured() && (
            <FieldRow
              secret
              label={t(eap.tls() && security() === "enterprise" ? "settings-network-private-key-password" : "settings-network-password")}
              placeholder={unchanged() ? t("settings-network-password-saved") : ""}
              value={() => draft() || saved()}
              onChange={(text) =>
                batch(() => {
                  remember("");
                  edit(text);
                  report("");
                })
              }
              problem={wrong}
              reveal={reveal}
            />
          )
        }
      </>
    ),
  };
}
