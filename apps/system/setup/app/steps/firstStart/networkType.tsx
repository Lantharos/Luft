import { createSignal, createTask, untrack } from "@lantharos/adler";
import { Button, language, OptionTile, t, Tiles } from "@lantharos/kontur";
import { computer, setNetworkType } from "../../commands.ts";
import { Neighbours } from "../../drawings/network.tsx";
import { Page } from "../../frame.tsx";
import { next } from "../../state/flow.ts";
import { report } from "../../state/report.ts";

const [home, setHome] = createSignal(true);

/** Whether the others on this network can be trusted. */
export function NetworkType() {
  const { newNetworks } = untrack(computer);
  const named = newNetworks.filter(({ wired }) => !wired).map(({ name }) => name);
  const saving = createTask(async () => {
    const kind = home() ? "home" : "public";
    await Promise.all(newNetworks.map(({ connection }) => setNetworkType(connection, kind))).then(
      next,
      report(t("setup-network-type-failed")),
    );
  });
  return (
    <Page
      title={
        named.length > 0
          ? t("setup-network-type-ask", { network: new Intl.ListFormat(language()).format(named) })
          : t("setup-network-type-ask-cable")
      }
      actions={<Button primary label={t("setup-continue")} busy={saving.busy} onClick={() => void saving.run()} />}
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
