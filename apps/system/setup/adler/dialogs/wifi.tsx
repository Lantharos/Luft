import { createSignal, untrack } from "@lantharos/adler";
import {
  Button,
  colors,
  Dialog,
  Icon,
  Labelled,
  openDialog,
  PasswordField,
  PickerDialog,
  t,
  TextField,
} from "@lantharos/kontur";
import { signalLevel } from "@luft/network";
import { setWifi, type Enterprise, type Security, type WifiNetwork } from "../commands.ts";
import { createTask } from "../sample/app.ts";
import { join, problemWith, secured, wifi } from "../state/network.ts";

const SIGNALS = { none: "wifi-zero", weak: "wifi-zero", ok: "wifi-low", good: "wifi", excellent: "wifi" } as const;
export const signalIcon = (strength: number) => SIGNALS[signalLevel(strength)];

const shortest = (security: Security) => ({ enterprise: 1, wep: 5, psk: 8, sae: 8, open: 0, owe: 0 })[security];

/** What nearly every workplace and school uses, with the system’s own certificates. */
const signedIn = (identity: string): Enterprise => ({
  method: "peap",
  inner: "mschapv2",
  identity,
  anonymousIdentity: "",
  caCertificate: null,
  systemCertificates: true,
  domain: "",
  clientCertificate: null,
  privateKey: null,
});

/** Asks for what a network wants to know, or for the name of one that hides it. */
export const askToJoin = (network?: WifiNetwork) =>
  openDialog((close) => {
    const [name, setName] = createSignal(network?.ssid ?? "");
    const [user, setUser] = createSignal("");
    const [password, setPassword] = createSignal("");
    const security = () => network?.security ?? (password() ? "psk" : "open");
    const enterprise = network?.security === "enterprise";
    const joining = createTask(() =>
      join({
        ssid: name().trim(),
        hidden: !network,
        security: security(),
        password: secured(security()) ? password() : "",
        saved: network?.saved,
        enterprise: enterprise ? signedIn(user().trim()) : null,
      }).then(close),
    );
    const ready = () =>
      !!name().trim() && password().length >= shortest(security()) && (!enterprise || !!user().trim());
    const submit = () => ready() && joining.run();
    const earlier = untrack(() => (network ? problemWith(network.ssid) : ""));
    const field = (label: string, value: () => string, write: (text: string) => void, first: boolean) => (
      <Labelled label={label}>
        <TextField autoFocus={first} label={label} placeholder="" value={value} onChange={write} onSubmit={submit} />
      </Labelled>
    );
    return (
      <Dialog
        title={network?.ssid ?? t("setup-network-hidden")}
        onClose={close}
        actions={
          <Button
            primary
            label={t("setup-network-join")}
            busy={joining.busy}
            disabled={() => !ready()}
            onClick={submit}
          />
        }
      >
        {!network && field(t("setup-network-name"), name, setName, true)}
        {enterprise && field(t("setup-account-user-name"), user, setUser, true)}
        <Labelled
          label={t("setup-network-password")}
          problem={() => !joining.busy() && (joining.error() || (!password() && earlier))}
        >
          <PasswordField
            autoFocus={!!network && !enterprise}
            label={t("setup-network-password")}
            placeholder=""
            value={password}
            onChange={setPassword}
            onSubmit={submit}
          />
        </Labelled>
      </Dialog>
    );
  });

const HIDDEN = "\0hidden";
const OFF = "\0off";

/** Every network in reach, one that hides its name, and turning Wi-Fi off. */
export const showAll = (choose: (network: WifiNetwork) => void) =>
  openDialog((close) => {
    const found = untrack(wifi)!.networks;
    const named = (ssid: string) => found.find((network) => network.ssid === ssid);
    return (
      <PickerDialog
        title={t("setup-network-all")}
        current={() => found.find(({ state }) => state === "connected")?.ssid ?? null}
        options={[
          ...found.map(({ ssid }) => [ssid, ssid] as const),
          [HIDDEN, t("setup-network-hidden-open")],
          [OFF, t("setup-network-turn-off")],
        ]}
        leading={(ssid) => {
          const network = named(ssid);
          const icon = network ? signalIcon(network.strength) : ssid === HIDDEN ? "plus" : "power";
          return <Icon name={icon} size={18} />;
        }}
        trailing={(ssid) => {
          const network = named(ssid);
          return network && secured(network.security) && <Icon name="lock" size={14} color={colors.muted} />;
        }}
        choose={(ssid) => {
          if (ssid === HIDDEN) askToJoin();
          else if (ssid === OFF) void setWifi(false);
          else choose(named(ssid)!);
        }}
        onClose={close}
      />
    );
  });
