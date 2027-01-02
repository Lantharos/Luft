import { feed } from "@lantharos/adler/shell";
import { Button, Dialog, Group, LinkRow, Loading, openDialog, Row, Section, Spinner, t } from "@lantharos/kontur";
import { onSection } from "../../../shell/launch";
import { computer } from "../../../shared/system";
import type { Account, Drive, OnlineAccounts, Provider } from "../types";
import { allowedPath } from "../../../shell/visibility";
import { showDetails, usageOf } from "./details";
import { Logo } from "./logo";
import { names } from "./services";
import { signIn } from "./session";

const online = feed<OnlineAccounts | null>("settings.accounts");

const add = () =>
  openDialog((close) => (
    <Dialog title={t("settings-page-add-account")} onClose={close}>
      <Group>
        {(Object.keys(names) as Provider[]).map((provider) => (
          <LinkRow
            leading={<Logo provider={provider} />}
            label={names[provider]}
            onClick={() => {
              close();
              signIn(provider);
            }}
          />
        ))}
      </Group>
    </Dialog>
  ));

function status({ standing, provider }: Account, drive?: Drive) {
  if (standing.kind === "signInAgain") return t("settings-accounts-sign-in-again-needed");
  if (drive?.paused) return t("settings-accounts-paused-" + drive.paused);
  if (drive?.state === "problem") return drive.problem ?? t("settings-accounts-not-connected");
  if (drive?.state === "offline") return t("settings-accounts-offline" + (drive.kept.length ? "-kept" : ""));
  if (drive?.syncing) return t("settings-accounts-syncing", { count: drive.syncing });
  if (drive?.state === "connecting") return t("settings-accounts-connecting");
  return names[provider];
}

function AccountRow({ account, drive }: { account: Account; drive?: Drive }) {
  const { provider, name, user } = account;
  const row = {
    leading: <Logo provider={provider} />,
    label: name,
    detail: user + " · " + status(account, drive),
  };
  if (computer().preview) return <Row {...row} />;
  const value = drive?.state === "connecting" ? <Spinner /> : usageOf(drive);
  return <LinkRow {...row} value={value} onClick={() => showDetails(account, drive)} />;
}

function Unavailable({ data }: { data: Exclude<OnlineAccounts, { state: "ready" }> | null }) {
  const id = "settings-accounts-" + (data?.state === "refused" || data?.state === "failed" ? data.state : "unavailable");
  return (
    <Group>
      <Row icon="cloud-off" label={t(id)} detail={data?.state === "failed" ? data.error : t(id + ".description")} />
    </Group>
  );
}

export function OnlineAccountList() {
  const { preview } = computer();
  return () => {
    const data = online();
    const ready = data?.state === "ready";
    const editable = ready && !preview && allowedPath("accounts/add");
    if (ready && !preview) onSection("accounts/add", add);
    return (
      <Section
        title={t("settings-accounts-online")}
        action={editable && <Button icon="plus" label={t("settings-homes-add-open")} onClick={add} />}
      >
        {data === undefined ? (
          <Loading label={t("settings-accounts-online")} />
        ) : data?.state !== "ready" ? (
          <Unavailable data={data} />
        ) : data.snapshot.accounts.length ? (
          <Group>
            {data.snapshot.accounts.map((account) => (
              <AccountRow account={account} drive={data.snapshot.drives.find((drive) => drive.account === account.id)} />
            ))}
          </Group>
        ) : (
          <view class="px-4 text-body text-muted">{t("settings-accounts-empty")}</view>
        )}
      </Section>
    );
  };
}
