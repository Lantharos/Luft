import { feed } from "@lantharos/adler/shell";
import { colors, Group, Icon, PictureTile, Row, Section, t, type IconName } from "@lantharos/kontur";
import { run } from "../../shared/bridge";
import { Action, confirm } from "../../shared/dialogs";
import { Managed } from "../../shared/managed";
import { computer } from "../../shared/system";
import type { UsbMode, UsbProtection } from "./types";
import { policy } from "../../shell/visibility";

const modes: UsbMode[] = ["off", "while-locked", "no-drives", "known-only"];
const icons: Record<UsbMode, IconName> = {
  off: "shield-off",
  "while-locked": "lock",
  "no-drives": "hard-drive",
  "known-only": "shield-check",
};

/** The ways of holding devices back that need a word first. */
const warnings: Partial<Record<UsbMode, { title: string; detail: string; action: string }>> = {
  off: { title: "settings-usb-turn-off-title", detail: "settings-usb-turn-off-warning", action: "settings-usb-turn-off" },
  "known-only": {
    title: "settings-usb-known-only-title",
    detail: "settings-usb-known-only-warning",
    action: "settings-usb-known-only-confirm",
  },
};

function choose(mode: UsbMode) {
  const warning = warnings[mode];
  if (!warning) return run("usbMode", mode);
  confirm({
    title: t(warning.title),
    detail: t(warning.detail),
    confirm: t(warning.action),
    destructive: mode === "off",
    op: "usbMode",
    data: mode,
  });
}

function Known({ trusted }: Pick<UsbProtection, "trusted">) {
  return (
    <Section title={t("settings-usb-trusted")}>
      <view class="px-4 text-body text-muted">{t("settings-usb-trusted-hint")}</view>
      {trusted.length > 0 && (
        <Group>
          {trusted.map(({ name, id }) => (
            <Row label={name}>
              <Action op="forgetUsb" data={() => id} label={t("settings-usb-forget")} />
            </Row>
          ))}
        </Group>
      )}
    </Section>
  );
}

export function Usb() {
  const data = feed<UsbProtection | null>("settings.usb");
  return () => {
    const state = data();
    if (!state || computer().preview) return null;
    const { mode, trusted, waiting } = state;
    const managed = policy()!.usb.protection !== null;
    const label = t("settings-usb-mode");
    const name = (id: UsbMode) => t("settings-usb-mode-" + id);
    return (
      <>
        <PictureTile
          label={label}
          action={managed && <Managed />}
          disabled={managed}
          value={() => mode}
          options={modes.map((id) => [id, name(id)] as const)}
          onChange={choose}
          picture={(id, selected) => (
            <Icon name={icons[id]} size={28} color={() => (selected() ? colors.accent : colors.text)} />
          )}
        />
        {waiting.length > 0 && (
          <Section title={t("settings-usb-waiting-count", { count: waiting.length })}>
            <Group>
              {waiting.map(({ name, id }) => (
                <Row label={name}>
                  <Action primary op="allowUsb" data={() => id} label={t("settings-usb-allow")} />
                </Row>
              ))}
            </Group>
          </Section>
        )}
        {(trusted.length > 0 || mode === "known-only") && <Known trusted={trusted} />}
      </>
    );
  };
}
