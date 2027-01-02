import { createMemo } from "@lantharos/adler";
import { colors, Group, Icon, IconButton, Row, Section, Spinner, t } from "@lantharos/kontur";
import { activateConnection, computer, network, scanForWifi, type WifiNetwork } from "../../../commands";
import { Action } from "../../../shared/dialogs";
import type { Current } from "../current";
import { showDetails } from "../overview";
import { SignalBars } from "../profile/details";
import { join, joinOpen, secured } from "./page";

/** What there is to know about a network before joining it. */
function standing({ state, joined, security }: WifiNetwork) {
  if (state === "connected") return t("settings-network-link-connected");
  if (joined) return t("settings-network-wifi-saved");
  return security === "enterprise" && t("settings-network-wifi-enterprise");
}

function connect(device: string, network: WifiNetwork) {
  if (network.saved) void activateConnection(network.saved, device);
  else if (!secured(network.security)) joinOpen(device, network);
  else join(device, network);
}

/** The Wi-Fi networks in sight. */
export function Nearby({ current, editProfile }: { current: Current; editProfile: (path: string) => void }) {
  const { preview } = computer();
  const { wifi } = current;
  const usable = createMemo(() => !!wifi()?.enabled);

  const rows = () => {
    const { known } = network()!;
    const networks = wifi()?.networks ?? [];
    if (!networks.length) return <Row icon="wifi" label={t("settings-network-wifi-searching")} />;
    return networks.map((network) => {
      const { ssid, state, saved, strength, security } = network;
      const editable = !preview && saved && known.some(({ connection, managed }) => connection === saved && !managed);
      return (
        <Row
          icon="wifi"
          label={ssid}
          detail={standing(network)}
          disabled={preview}
          onClick={() => {
            if (state === "connected") showDetails(current, editProfile);
            else if (state !== "connecting") connect(wifi()!.device, network);
          }}
        >
          {state === "connecting" && <Spinner />}
          {editable && (
            <IconButton
              icon="settings"
              label={t("settings-network-wifi-settings")}
              onClick={() => editProfile(saved)}
            />
          )}
          {secured(security) && <Icon name="lock" size={13} color={colors.muted} />}
          <SignalBars strength={strength} />
        </Row>
      );
    });
  };
  return (
    <Section
      title={t("settings-network-wifi")}
      action={() =>
        usable() && !preview && <Action label={t("settings-scan")} onClick={() => scanForWifi(wifi()!.device)} />
      }
    >
      <Group>
        {() => usable() && rows()}
        {() =>
          usable() &&
          !preview && <Row icon="plus" label={t("settings-network-hidden-open")} onClick={() => join(wifi()!.device)} />
        }
      </Group>
    </Section>
  );
}
