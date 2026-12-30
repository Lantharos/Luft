import { Button, NavTile, Section, t, Tiles } from "@luft/kontur";
import { confirm, perform, restart } from "../system/action";
import { enroll, removeKeys } from "./secureBoot";
import type { StartupState } from "./state";

const install = () =>
  confirm(
    {
      title: "settings-security-signed-startup",
      detail: "settings-security-signed-startup-purpose",
      action: "settings-protection-turn-on",
    },
    { action: "installSignedStartup" },
  );

interface ProtectionsProps {
  state: StartupState;
  encrypted: boolean;
}

function SecureBoot({ state, encrypted }: ProtectionsProps) {
  const { signingKey: key, secureBoot } = state;
  const next = key.state === "enrolled" && key.nextKey ? key.nextKey : key.state;
  const pending = next === "pending";
  const label = t("settings-security-secure-boot");
  const tile = (value: string, onClick?: () => void) => (
    <NavTile icon="shield-check" label={label} value={t(value)} onClick={onClick} />
  );
  if (secureBoot !== "on") return tile("settings-secure-boot-off");
  if (next === "enrolled") return tile("settings-secure-boot-ready");
  const standing = pending ? "settings-secure-boot-pending-title" : "settings-secure-boot-not-set-up";
  return tile(standing, pending || key.available ? () => enroll(state, encrypted, pending) : undefined);
}

function SignedStartup({ installed, measured }: StartupState["startup"]) {
  const label = t("settings-security-signed-startup");
  const detail = installed ? (measured ? "-on" : "-restart") : "-purpose";
  return (
    <NavTile
      icon="stamp"
      label={label}
      detail={t("settings-security-signed-startup" + detail)}
      trailing={
        installed ? (
          !measured && <Button label={t("settings-protection-restart")} onClick={restart} />
        ) : (
          <Button label={t("settings-protection-turn-on")} onClick={install} />
        )
      }
    />
  );
}

function AntiCheat({ antiCheat, signingKey }: StartupState) {
  const missing = antiCheat.requirements.find(({ met }) => !met)?.missing;
  const removing = signingKey.removingOtherKeys;
  const ready = antiCheat.usesLuftKey
    ? "settings-security-anti-cheat-luft-key"
    : "settings-security-anti-cheat-ready-description";
  return (
    <NavTile
      icon="gamepad-2"
      label={t(missing ? "settings-security-anti-cheat" : "settings-security-anti-cheat-ready")}
      detail={removing ? t("settings-security-anti-cheat-removing") : missing || t(ready)}
      trailing={
        removing ? (
          <view class="items-center gap-2">
            <Button
              label={t("settings-protection-cancel")}
              onClick={() => perform("settings-security-anti-cheat", { action: "keepOtherKeys" })}
            />
            <Button label={t("settings-protection-restart")} onClick={restart} />
          </view>
        ) : (
          signingKey.otherKeys.length > 0 && (
            <Button label={t("settings-protection-remove")} onClick={() => removeKeys(signingKey.otherKeys)} />
          )
        )
      }
    />
  );
}

/** What checks how this computer starts. */
export function Protections({ state, encrypted }: ProtectionsProps) {
  const { signingKey, secureBoot, startup, tpm, antiCheat } = state;
  const signed =
    startup.installed || (startup.available && !startup.withoutKey && signingKey.state === "enrolled");
  const games = antiCheat.requirements.length > 0;
  if (!signed && secureBoot === "unsupported" && !tpm.usable && !games) return null;
  return (
    <Section title={t("settings-security-protections")}>
      <Tiles fill narrowest={300}>
        {secureBoot !== "unsupported" && <SecureBoot state={state} encrypted={encrypted} />}
        {signed && <SignedStartup {...startup} />}
        {tpm.usable && <NavTile icon="microchip" label={t("settings-security-chip")} detail={t("settings-security-chip-description")} />}
        {games && <AntiCheat {...state} />}
      </Tiles>
    </Section>
  );
}
