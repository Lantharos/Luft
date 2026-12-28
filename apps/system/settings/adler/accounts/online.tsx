import { createSignal, feed } from "@lantharos/adler";
import { Button, Dialog, t } from "@luft/porcelain";
import type { Account, Drive, OnlineAccounts, Provider, Removal } from "../../src/lib/bindings";
import { heading } from "../controls";
import { computer, dialog, info, navigation, setDialog } from "../sections/shared";
import { Action, close, field, loading, scroll, run } from "../connections/common";
import { names, offered, services, signIn } from "./session";
import { Prints } from "./prints";
import { People } from "./profile";
import { Calendars } from "./calendars";
import { Keys } from "./keys";

function add() {
  setDialog(() => () => (
    <Dialog title={t("settings-page-add-account")} onClose={close}>
      {scroll(
        (Object.keys(names) as Provider[]).map((id) =>
          navigation(names[id], id === "caldav" ? "calendar" : id === "webdav" ? "server" : "globe", () => signIn(id)),
        ),
        307,
      )}
    </Dialog>
  ));
}

function remove(account: Account, force = false) {
  const title = t(force ? "settings-accounts-unsynced-title" : "settings-accounts-remove-confirm");
  const note = force
    ? t("settings-accounts-unsynced-description", { name: account.name })
    : t(account.services.includes("files") ? "settings-accounts-remove-note" : "settings-accounts-remove-calendars-note", {
        provider: names[account.provider],
      });
  setDialog(() => () => (
    <Dialog
      title={title}
      onClose={close}
      actions={
        <Action<Removal>
          destructive
          op="remove"
          label={t(force ? "settings-accounts-unsynced-remove" : "settings-accounts-remove")}
          data={() => ({ account: account.id, discardUnsynced: force })}
          done={(result) => (result === "mayLoseFiles" ? remove(account, true) : close())}
        />
      }
    >
      <view class="font-medium truncate">{account.name}</view>
      <view class="text-sm text-muted">{note}</view>
    </Dialog>
  ));
}

const size = (n: number) => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GiB" : Math.ceil(n / 1048576) + " MiB");
function details(account: Account, drive?: Drive) {
  const { id, provider, user, server, standing } = account;
  const name = field("settings-accounts-name", account.name);
  const password = field("settings-accounts-app-specific-password", "", true);
  const picked = services(provider, account.services);
  const passwordNeeded = () =>
    provider === "icloud" && picked.get().includes("calendars") && !account.services.includes("calendars");
  const servicesChanged = () =>
    picked.get().length !== account.services.length || picked.get().some((v) => !account.services.includes(v));
  const [busy, setBusy] = createSignal(false);
  const save = () => {
    const owner = dialog();
    const next = name.get().trim();
    const done = () => {
      if (dialog() === owner) close();
    };
    const rename = () => {
      if (next !== account.name) run("rename", { account: id, name: next }, done);
      else done();
    };
    setBusy(true);
    if (servicesChanged()) run("services", { account: id, services: picked.get(), password: password.get() }, rename);
    else rename();
  };
  setDialog(() => () => (
    <Dialog
      title={names[provider]}
      width={496}
      onClose={close}
      actions={
        <>
          <Button disabled={busy} label={t("settings-accounts-remove")} onClick={() => remove(account)} />
          <Button
            primary
            label={t("settings-adler-save")}
            disabled={() => !name.get().trim() || !picked.get().length || (passwordNeeded() && !password.get())}
            busy={busy}
            onClick={save}
          />
        </>
      }
    >
      {scroll(
        <>
          {name.render()}
          {info("settings-accounts-user", user)}
          {server && info("settings-accounts-server", server)}
          {standing.kind === "signInAgain" && <view class="text-sm text-muted">{standing.reason}</view>}
          {drive && info("settings-accounts-folder", drive.path)}
          {drive?.usage &&
            info(
              "settings-accounts-storage",
              t("settings-accounts-storage-used", { used: size(drive.usage.used), total: size(drive.usage.total) }),
            )}
          {offered(provider).length > 1 && picked.render()}
          {() => passwordNeeded() && password.render()}
          <Button label={t("settings-accounts-sign-in-again")} onClick={() => signIn(provider, account)} />
        </>,
      )}
    </Dialog>
  ));
}

function status(account: Account, drive?: Drive) {
  if (account.standing.kind === "signInAgain") return t("settings-accounts-sign-in-again-needed");
  if (drive?.paused) return t("settings-accounts-paused-" + drive.paused);
  if (drive?.problem) return drive.problem;
  if (drive?.syncing) return t("settings-accounts-syncing", { count: drive.syncing });
  if (drive?.state === "offline" || drive?.state === "connecting") return t("settings-accounts-" + drive.state);
  return account.user;
}

export function Accounts() {
  const online = feed<OnlineAccounts | null>("settings.accounts");
  return (
    <>
      <People />
      <Prints />
      <Keys />
      {heading("settings-accounts-online")}
      {() => {
        const data = online();
        if (data === undefined) return loading();
        if (data?.state !== "ready")
          return (
            <view class="text-muted py-3">
              {t(
                data?.state === "refused"
                  ? "settings-accounts-refused"
                  : data?.state === "failed"
                    ? "settings-accounts-failed"
                    : "settings-accounts-unavailable",
              )}
            </view>
          );
        const { accounts, drives } = data.snapshot;
        return (
          <>
            {accounts.map((account) => {
              const drive = drives.find((d) => d.account === account.id);
              const text = status(account, drive);
              return computer().preview
                ? info("settings-accounts-name", account.name)
                : navigation(account.name, "globe", () => details(account, drive), text);
            })}
            {computer().preview && !accounts.length && (
              <view class="text-sm text-muted">{t("settings-adler-accounts-empty")}</view>
            )}
            {!computer().preview && navigation(t("settings-page-add-account"), "plus", add)}
          </>
        );
      }}
      <Calendars />
    </>
  );
}
