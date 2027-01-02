import { createSignal } from "@lantharos/adler";
import { Button, OptionTile, t, Tiles } from "@lantharos/kontur";
import { Neighbours } from "../drawings/network.tsx";
import { Page } from "../frame.tsx";
import { next } from "../state/flow.ts";

const [home, setHome] = createSignal(true);

/** Whether the others on this network can be trusted. */
export function NetworkType() {
  return (
    <Page
      title={t("setup-network-type-ask", { network: "Lantharos" })}
      actions={<Button primary label={t("setup-continue")} onClick={next} />}
    >
      <Tiles columns={2}>
        <OptionTile
          label={t("setup-network-type-home")}
          detail={t("setup-network-type-home-short")}
          selected={home}
          onClick={() => setHome(true)}
        >
          <Neighbours open />
        </OptionTile>
        <OptionTile
          label={t("setup-network-type-public")}
          detail={t("setup-network-type-public-short")}
          selected={() => !home()}
          onClick={() => setHome(false)}
        >
          <Neighbours open={false} />
        </OptionTile>
      </Tiles>
    </Page>
  );
}
