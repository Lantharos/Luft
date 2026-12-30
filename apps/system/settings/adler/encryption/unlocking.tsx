import { Button, closeDialogs, Dialog, NavTile, Section, t, Tiles } from "@luft/kontur";
import { field } from "../shared/form";
import { confirm, perform, step } from "../system/action";
import { checkKey, showKey, unlock } from "./key";
import type { Disk } from "./state";

function keep(key: string | null, description: string) {
  if (!key) return closeDialogs();
  showKey({ key, required: true, title: t("settings-recovery-fresh-title"), description: t(description) });
}

const extraKey = (key: string | null) => keep(key, "settings-encryption-new-key-description");

const replace = () =>
  unlock(
    {
      title: "settings-recovery-replace-title",
      detail: "settings-recovery-replace-description",
      action: "settings-recovery-replace-key",
    },
    { action: "replace" },
    (key) => keep(key, "settings-recovery-fresh-description"),
  );

const texts = {
  add: {
    title: "settings-encryption-add-pin-title",
    detail: "settings-encryption-add-pin-description",
    action: "settings-encryption-add-pin",
  },
  change: {
    title: "settings-encryption-change-pin-title",
    detail: "settings-encryption-change-pin-description",
    action: "settings-encryption-change-pin",
  },
  relink: {
    title: "settings-encryption-relink-title",
    detail: "settings-encryption-relink-pin-description",
    action: "settings-encryption-relink",
  },
};

function askPin(purpose: keyof typeof texts) {
  step(() => {
    const pin = field(purpose === "add" ? "settings-encryption-pin-field" : "settings-encryption-new-pin-field", "", {
      secret: true,
      check: (value) => /\D/.test(value) && "settings-encryption-pin-digits-only",
    });
    const again = field("settings-encryption-confirm-field", "", {
      secret: true,
      check: (value) => value !== pin.get() && "settings-encryption-pins-differ",
    });
    const ready = () => /^\d{6,20}$/.test(pin.get()) && pin.get() === again.get();
    const submit = () => {
      if (ready()) unlock(texts[purpose], { action: "setup", pin: pin.get() }, extraKey);
    };
    return (
      <Dialog
        title={t(texts[purpose].title)}
        onClose={closeDialogs}
        actions={<Button primary disabled={() => !ready()} label={t("settings-protection-continue")} onClick={submit} />}
      >
        <view class="text-body text-muted">{t("settings-encryption-pin-length", { min: 6, max: 20 })}</view>
        {pin.render(submit, true)}
        {again.render(submit)}
      </Dialog>
    );
  });
}

function Repair({ changed, pin }: { changed: boolean; pin: boolean }) {
  const title = changed ? "settings-encryption-starts-differently" : "settings-encryption-relink-title";
  const accept = () =>
    confirm(
      { title, detail: "settings-encryption-starts-differently-description", action: "settings-encryption-confirm" },
      { action: "accept" },
    );
  const relink = () => {
    if (pin) return askPin("relink");
    unlock(
      { title, detail: "settings-encryption-relink-description", action: "settings-encryption-relink" },
      { action: "setup", pin: "" },
      extraKey,
    );
  };
  return (
    <NavTile icon="triangle-alert" label={t(title)} onClick={changed ? accept : relink} />
  );
}

function chipTiles(pin: boolean, passphrase: boolean) {
  return [
    <NavTile
      icon="key-round"
      label={t(pin ? "settings-encryption-change-pin" : "settings-encryption-add-pin-row")}
      onClick={() => askPin(pin ? "change" : "add")}
    />,
    pin && (
      <NavTile
        icon="lock-open"
        label={t("settings-encryption-remove-pin")}
        onClick={() =>
          unlock(
            {
              title: "settings-encryption-remove-pin-title",
              detail: "settings-encryption-remove-pin-description",
              action: "settings-encryption-remove-pin",
            },
            { action: "setup", pin: "" },
            extraKey,
          )
        }
      />
    ),
    <NavTile
      icon="microchip"
      label={t("settings-encryption-stop-chip")}
      onClick={() =>
        unlock(
          {
            title: "settings-encryption-stop-chip-title",
            detail: "settings-encryption-stop-chip-" + (passphrase ? "passphrase" : "recovery-key"),
            action: "settings-encryption-stop-chip",
          },
          { action: "forget" },
        )
      }
    />,
  ];
}

const useChip = () =>
  unlock(
    {
      title: "settings-encryption-chip-unlock",
      detail: "settings-encryption-chip-setup-description",
      action: "settings-protection-set-up",
    },
    { action: "setup", pin: "" },
    extraKey,
  );

function RecoveryKey({ stored, older }: { stored: boolean; older: boolean }) {
  const show = () =>
    perform<string>("settings-recovery-shown-title", { action: "show" }, (key) =>
      showKey({
        key,
        title: t("settings-recovery-shown-title"),
        description: t("settings-recovery-shown-description"),
      }),
    );
  return (
    <Section title={t("settings-recovery-title")}>
      {older && <view class="text-body text-muted px-4">{t("settings-recovery-older-description")}</view>}
      <Tiles columns={3} fill>
        {stored && <NavTile icon="eye" label={t("settings-recovery-show")} onClick={show} />}
        <NavTile icon="check" label={t("settings-recovery-check")} onClick={() => checkKey(stored, older)} />
        <NavTile icon="refresh-cw" label={t("settings-recovery-replace")} onClick={replace} />
      </Tiles>
    </Section>
  );
}

interface UnlockingProps {
  disk: Disk;
  /** Whether the security chip can hold a key. */
  usable: boolean;
  secureBoot: boolean;
}

export function Unlocking({ disk, usable, secureBoot }: UnlockingProps) {
  const chip = disk.unlock.includes("tpm");
  const pin = disk.unlock.includes("pin");
  return (
    <>
      {chip && (disk.secureBootChanged || disk.tpmRefused) && <Repair changed={disk.secureBootChanged} pin={pin} />}
      {(chip || usable) && (
        <Section title={t("settings-encryption-unlock-title")}>
          {chip ? (
            <Tiles columns={3} fill>
              {chipTiles(pin, disk.unlock.includes("passphrase"))}
            </Tiles>
          ) : (
            <NavTile
              icon="microchip"
              label={t("settings-encryption-chip-unlock")}
              detail={!secureBoot && t("settings-encryption-chip-needs-secure-boot")}
              disabled={!secureBoot}
              onClick={useChip}
            />
          )}
        </Section>
      )}
      <RecoveryKey stored={disk.recoveryKeyStored} older={disk.olderRecoveryKey} />
    </>
  );
}
