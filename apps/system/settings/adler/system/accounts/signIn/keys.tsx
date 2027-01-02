import { feed } from "@lantharos/adler/shell";
import { Button, IconButton, NavTile, Section, t, Tiles, ToggleTile } from "@lantharos/kontur";
import { run } from "../../../shared/bridge";
import { Managed } from "../../../shared/managed";
import { computer } from "../../../shared/system";
import type { SignInChange, SignInEnrolled, SignInKey, SignInMethods } from "../types";
import { addMethod, removeMethod, reportRefusal } from "./method";
import { allowedWay } from "./ways";

const methods = feed<SignInMethods | null>("settings.signin");

function keyTiles({ id, name, standing, lockOnRemoval }: SignInKey) {
  const { preview } = computer();
  const label = name || t("settings-users-keys-key");
  const counts = standing === "counts";
  return [
    <NavTile
      icon="security-key"
      label={label}
      detail={!counts && t("settings-users-keys-standing-" + standing)}
      trailing={
        !preview && (
          <view class="items-center gap-1">
            {standing === "add-again" && allowedWay("security-key") && (
              <Button label={t("settings-users-keys-add-again")} onClick={() => addMethod("key")} />
            )}
            <IconButton
              icon="trash"
              label={t("settings-users-keys-remove-key")}
              onClick={() => removeMethod("key", id, label)}
            />
          </view>
        )
      }
    />,
    counts && !preview && (
      <ToggleTile
        icon="lock"
        label={t("settings-users-keys-lock")}
        checked={() => lockOnRemoval}
        onChange={(lock) => run<SignInChange>("lock", { id, lock }, reportRefusal)}
      />
    ),
  ];
}

function Card({ id, name }: SignInEnrolled) {
  const label = name || t("settings-users-keys-card");
  return (
    <NavTile
      icon="id-card"
      label={label}
      trailing={
        !computer().preview && (
          <IconButton
            icon="trash"
            label={t("settings-users-keys-remove-card")}
            onClick={() => removeMethod("card", id, label)}
          />
        )
      }
    />
  );
}

export function Keys() {
  return () => {
    const data = methods();
    if (!data) return null;
    const { securityKeys, smartCards } = data;
    const editable = !computer().preview;
    if (!editable && !securityKeys.length && !smartCards.length) return null;
    const addsKey = editable && allowedWay("security-key");
    const addsCard = editable && allowedWay("smart-card");
    return (
      <Section
        title={t("settings-users-keys")}
        action={
          <view class="gap-2">
            {addsKey && (
              <Button icon="plus" label={t("settings-users-keys-add-key-open")} onClick={() => addMethod("key")} />
            )}
            {addsCard && (
              <Button icon="plus" label={t("settings-users-keys-add-card-open")} onClick={() => addMethod("card")} />
            )}
            {editable && !addsKey && !addsCard && <Managed />}
          </view>
        }
      >
        <Tiles>
          {[
            ...securityKeys.flatMap(keyTiles),
            ...smartCards.map((card) => (
              <Card {...card} />
            )),
          ]}
        </Tiles>
      </Section>
    );
  };
}
