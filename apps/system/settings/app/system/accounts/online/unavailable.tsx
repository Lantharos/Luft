import { Group, Row, t } from "@lantharos/kontur";
import type { OnlineAccounts } from "../../../commands";

/** Why there are no online accounts to show. */
export function Unavailable({ data }: { data: Exclude<OnlineAccounts, { state: "ready" }> | null }) {
  const row = () => {
    switch (data?.state) {
      case "failed":
        return <Row icon="cloud-off" label={t("settings-accounts-failed")} detail={data.error} />;
      case "refused":
        return (
          <Row
            icon="cloud-off"
            label={t("settings-accounts-refused")}
            detail={t("settings-accounts-refused.description")}
          />
        );
      default:
        return (
          <Row
            icon="cloud-off"
            label={t("settings-accounts-unavailable")}
            detail={t("settings-accounts-unavailable.description")}
          />
        );
    }
  };
  return <Group>{row()}</Group>;
}
