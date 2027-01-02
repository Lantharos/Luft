import { createSignal, untrack } from "@lantharos/adler";
import { Button, language, OptionTile, t, Tiles } from "@lantharos/kontur";
import { computer, setNetworkType } from "../commands.ts";
import { Neighbours } from "../drawings/network.tsx";
import { Page } from "../frame.tsx";
import { createTask } from "../sample/app.ts";
import { next } from "../state/flow.ts";
import { report } from "../state/report.ts";

const [home, setHome] = createSignal(true);

/** Whether the others on this network can be trusted. */
export function NetworkType() {
  const { newNetworks } = untrack(computer);
  const names = new Intl.ListFormat(language()).format(newNetworks.map(({ name }) => name));
  const saving = createTask(async () => {
    const kind = home() ? "home" : "public";
    await Promise.all(newNetworks.map(({ connection }) => setNetworkType(connection, kind))).then(
      next,
      report("setup-network-type-failed"),
    );
  });
  return (
    <Page
      title={t("setup-network-type-ask", { network: names })}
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
