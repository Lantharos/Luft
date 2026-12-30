import { Button, Group, LinkRow, Row, Section, t, ValueRow } from "@luft/kontur";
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
  if (secureBoot !== "on") return <ValueRow label={label} value={t("settings-secure-boot-off")} />;
  if (next === "enrolled") return <ValueRow label={label} value={t("settings-secure-boot-ready")} />;
  const detail = t(pending ? "settings-secure-boot-pending-title" : "settings-secure-boot-not-set-up");
  if (!pending && !key.available) return <ValueRow label={label} value={detail} />;
  return <LinkRow label={label} detail={detail} onClick={() => enroll(state, encrypted, pending)} />;
}

function SignedStartup({ installed, measured }: StartupState["startup"]) {
  const label = t("settings-security-signed-startup");
  if (!installed)
    return (
      <Row label={label} detail={t("settings-security-signed-startup-purpose")}>
        <Button label={t("settings-protection-turn-on")} onClick={install} />
      </Row>
    );
  if (measured) return <Row label={label} detail={t("settings-security-signed-startup-on")} />;
  return (
    <Row label={label} detail={t("settings-security-signed-startup-restart")}>
      <Button label={t("settings-protection-restart")} onClick={restart} />
    </Row>
  );
}

function AntiCheat({ antiCheat, signingKey }: StartupState) {
  const missing = antiCheat.requirements.find(({ met }) => !met)?.missing;
  const removing = signingKey.removingOtherKeys;
  const ready = antiCheat.usesLuftKey
    ? "settings-security-anti-cheat-luft-key"
    : "settings-security-anti-cheat-ready-description";
  return (
    <Row
      label={t(missing ? "settings-security-anti-cheat" : "settings-security-anti-cheat-ready")}
      detail={removing ? t("settings-security-anti-cheat-removing") : missing || t(ready)}
    >
      {removing ? (
        <>
          <Button
            label={t("settings-protection-cancel")}
            onClick={() => perform("settings-security-anti-cheat", { action: "keepOtherKeys" })}
          />
          <Button label={t("settings-protection-restart")} onClick={restart} />
        </>
      ) : (
        signingKey.otherKeys.length > 0 && (
          <Button label={t("settings-protection-remove")} onClick={() => removeKeys(signingKey.otherKeys)} />
        )
      )}
    </Row>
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
      <Group>
        {secureBoot !== "unsupported" && <SecureBoot state={state} encrypted={encrypted} />}
        {signed && <SignedStartup {...startup} />}
        {tpm.usable && <Row label={t("settings-security-chip")} detail={t("settings-security-chip-description")} />}
        {games && <AntiCheat {...state} />}
      </Group>
    </Section>
  );
}
