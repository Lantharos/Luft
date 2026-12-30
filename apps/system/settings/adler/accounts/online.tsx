import { allowedPath } from "../visibility";
import { onSection } from "../launch";
import { createSignal, feed } from "@lantharos/adler";
import { Button, Dialog, Spinner, colors, t } from "@luft/porcelain";
import type { Account, Drive, OnlineAccounts, Provider, Removal } from "../../src/lib/bindings";
import { heading } from "../controls";
import { computer, dialog, info, navigation, setDialog } from "../sections/shared";
import { Action, close, field, loading, scroll, run } from "../connections/common";
import { paths } from "../../src/lib/panels/system/accounts/online/marks/paths";
import { names, offered, services, signIn } from "./session";
import type { Navigation } from "../pages";
import { NavGrid } from "../visual/navigation";
import { AddTile, Dashboard, caption } from "../sections/dashboard";
import { People, Others } from "./profile";
import { Calendars } from "./calendars";

function mark(provider: Provider, size: number, color = colors.text) {
  if (provider === "caldav") return "calendar";
  if (provider === "webdav") return "server";
  return (
    <image
      src={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="' + paths[provider] + '"/></svg>'}
      style={{ width: size, height: size, shrink: 0 }}
      tint={color}
      fit="contain"
    />
  );
}

function add() {
  setDialog(() => () => (
    <Dialog title={t("settings-page-add-account")} onClose={close}>
      {scroll(
        (Object.keys(names) as Provider[]).map((id) => navigation(names[id], mark(id, 18), () => signIn(id))),
        307,
      )}
    </Dialog>
  ));
}

function remove(account: Account, force = false) {
  const title = t(force ? "settings-accounts-unsynced-title" : "settings-accounts-remove-confirm");
  const note = force
    ? t("settings-accounts-unsynced-description", { name: account.name })
    : t(
        account.services.includes("files")
          ? "settings-accounts-remove-note"
          : "settings-accounts-remove-calendars-note",
        {
          provider: names[account.provider],
        },
      );
  setDialog(() => () => (
    <Dialog
      title={title}
      onClose={close}
      actions={
        <Action<Removal>
          primary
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
      size="medium"
      onClose={close}
      actions={
        <>
          <Button disabled={busy} label={t("settings-accounts-remove")} onClick={() => remove(account)} />
          <Button
            primary
            label={t("settings-users-save")}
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
  if (drive?.state === "problem") return drive.problem ?? t("settings-accounts-not-connected");
  if (drive?.state === "offline" && drive.kept.length) return t("settings-accounts-offline-kept");
  if (drive?.syncing) return t("settings-accounts-syncing", { count: drive.syncing });
  if (drive?.state === "offline" || drive?.state === "connecting") return t("settings-accounts-" + drive.state);
  return names[account.provider];
}

export function Accounts({ open, visible }: Navigation) {
  const online = feed<OnlineAccounts | null>("settings.accounts");
  return (
    <>
      <People />
      <NavGrid ids={(["signIn", "login"] as const).filter(visible)} open={open} />
      <Others manage={visible("encryption") && visible("signIn")} />
      {heading("settings-accounts-online")}
      {() => {
        const data = online();
        if (data === undefined) return loading();
        if (data?.state !== "ready") {
          const message =
            data?.state === "refused"
              ? "settings-accounts-refused"
              : data?.state === "failed"
                ? "settings-accounts-failed"
                : "settings-accounts-unavailable";
          return (
            <view class="flex-col gap-2.5 p-4 bg-raised rounded-[20px]">
              {caption("cloud-off", t(message))}
              <view class="text-muted text-[13px]">
                {data?.state === "failed" ? data.error : t(message + ".description")}
              </view>
            </view>
          );
        }
        if (!computer().preview) onSection("accounts/add", add);
        const { accounts, drives } = data.snapshot;
        const { preview } = computer();
        if (preview && !accounts.length) return <view class="text-sm text-muted">{t("settings-accounts-empty")}</view>;
        const tiles = accounts.map((account) => {
          const drive = drives.find((d) => d.account === account.id);
          const usage = drive?.usage;
          const icon = mark(account.provider, 15, colors.muted);
          return (
            <view
              class="grow flex-col gap-2.5 p-4 bg-raised rounded-[20px]"
              style={
                preview ? undefined : { hover: { background: colors.hover }, pressed: { background: colors.selected } }
              }
              accessibility={preview ? undefined : { role: "button", label: account.name }}
              onClick={preview ? undefined : () => details(account, drive)}
            >
              {caption(icon, account.name, false, drive?.state === "connecting" && <Spinner />)}
              <view class="flex-col">
                <view class="text-sm truncate">{account.user}</view>
                <view class="text-[13px] text-muted truncate">{status(account, drive)}</view>
              </view>
              {usage && usage.total > 0 && (
                <view class="bg-selected h-1 rounded-full">
                  <view
                    class="rounded-full"
                    style={{ width: `${Math.min(100, (100 * usage.used) / usage.total)}%`, background: colors.accent }}
                  />
                </view>
              )}
            </view>
          );
        });
        if (!preview && allowedPath("accounts/add"))
          tiles.push(<AddTile label={t("settings-page-add-account")} onClick={add} />);
        return <Dashboard columns={accounts.length ? 3 : 1} items={tiles} />;
      }}
      <Calendars />
    </>
  );
}
