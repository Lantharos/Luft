import { feed } from "@lantharos/adler";
import { Button, Group, IconButton, Row, Section, SwitchRow, t } from "@luft/kontur";
import { run } from "../../shared/bridge";
import { computer } from "../../shared/system";
import type { SignInChange, SignInEnrolled, SignInKey, SignInMethods } from "../../shared/types";
import { addMethod, removeMethod, reportRefusal } from "./method";
import { allowedWay } from "./ways";

const methods = feed<SignInMethods | null>("settings.signin");

function Key({ id, name, standing, lockOnRemoval }: SignInKey) {
  const { preview } = computer();
  const label = name || t("settings-users-keys-key");
  const counts = standing === "counts";
  return (
    <>
      <Row icon="security-key" label={label} detail={!counts && t("settings-users-keys-standing-" + standing)}>
        {!preview && standing === "add-again" && allowedWay("security-key") && (
          <Button label={t("settings-users-keys-add-again")} onClick={() => addMethod("key")} />
        )}
        {!preview && (
          <IconButton
            icon="trash"
            label={t("settings-users-keys-remove-key")}
            onClick={() => removeMethod("key", id, label)}
          />
        )}
      </Row>
      {counts && !preview && (
        <SwitchRow
          label={t("settings-users-keys-lock")}
          checked={() => lockOnRemoval}
          onChange={(lock) => run<SignInChange>("lock", { id, lock }, reportRefusal)}
        />
      )}
    </>
  );
}

function Card({ id, name }: SignInEnrolled) {
  const label = name || t("settings-users-keys-card");
  return (
    <Row icon="id-card" label={label}>
      {!computer().preview && (
        <IconButton
          icon="trash"
          label={t("settings-users-keys-remove-card")}
          onClick={() => removeMethod("card", id, label)}
        />
      )}
    </Row>
  );
}

export function Keys() {
  return () => {
    const data = methods();
    if (!data) return null;
    const { securityKeys, smartCards } = data;
    const editable = !computer().preview;
    const addsKey = editable && allowedWay("security-key");
    const addsCard = editable && allowedWay("smart-card");
    if (!securityKeys.length && !smartCards.length && !addsKey && !addsCard) return null;
    return (
      <Section title={t("settings-users-keys")}>
        <Group>
          {securityKeys.map((key) => (
            <Key {...key} />
          ))}
          {smartCards.map((card) => (
            <Card {...card} />
          ))}
          {addsKey && <Row icon="plus" label={t("settings-users-keys-add-key-open")} onClick={() => addMethod("key")} />}
          {addsCard && (
            <Row icon="plus" label={t("settings-users-keys-add-card-open")} onClick={() => addMethod("card")} />
          )}
        </Group>
      </Section>
    );
  };
}
