import { createTask } from "@lantharos/adler";
import { Button, bytes, Dialog, Group, openDialog, Row, t, ValueRow } from "@lantharos/kontur";
import { removeAccount, renameAccount, setAccountServices, type Account, type Drive } from "../../../commands";
import { confirm } from "../../../shared/dialogs";
import { field } from "../../../shared/form";
import { names, pickServices } from "./services";
import { signIn } from "./session";

/** Asks again when files made here haven’t reached the account yet. */
function remove(account: Account, done: () => void, force = false) {
  const { id, name, provider, services } = account;
  const kept = services.includes("files") ? "settings-accounts-remove-note" : "settings-accounts-remove-calendars-note";
  confirm({
    title: force ? t("settings-accounts-unsynced-title") : name,
    detail: force ? t("settings-accounts-unsynced-description", { name }) : t(kept, { provider: names[provider] }),
    confirm: t(force ? "settings-accounts-unsynced-remove" : "settings-accounts-remove"),
    onConfirm: async () => {
      if ((await removeAccount(id, force)) === "mayLoseFiles") remove(account, done, true);
      else done();
    },
  });
}

export const usageOf = (drive?: Drive) =>
  drive?.usage &&
  t("settings-accounts-storage-used", { used: bytes(drive.usage.used), total: bytes(drive.usage.total) });

export const showDetails = (account: Account, drive?: Drive) =>
  openDialog((close) => {
    const { id, provider, user, server, standing, services } = account;
    const name = field(t("settings-accounts-name"), account.name);
    const password = field(t("settings-accounts-app-specific-password"), "", { secret: true });
    const picked = pickServices(provider, services);
    const usage = usageOf(drive);
    const needsPassword = () =>
      provider === "icloud" && picked.get().includes("calendars") && !services.includes("calendars");
    const changed = () =>
      picked.get().length !== services.length || picked.get().some((service) => !services.includes(service));
    const ready = () => !!name.get() && !!picked.get().length && (!needsPassword() || !!password.raw());
    const { busy, run } = createTask(async () => {
      if (changed()) await setAccountServices(id, picked.get(), password.raw());
      if (name.get() !== account.name) await renameAccount(id, name.get());
      close();
    });
    const save = () => {
      if (ready() && !busy()) void run();
    };
    const signInAgain = () => {
      close();
      signIn(provider, account);
    };
    return (
      <Dialog
        title={names[provider]}
        size="medium"
        onClose={close}
        actions={
          <>
            <Button
              destructive
              disabled={busy}
              label={t("settings-accounts-remove")}
              onClick={() => remove(account, close)}
            />
            <Button label={t("settings-accounts-sign-in-again")} disabled={busy} onClick={signInAgain} />
            <Button primary label={t("settings-users-save")} disabled={() => !ready()} busy={busy} onClick={save} />
          </>
        }
      >
        {standing.kind === "signInAgain" && <view class="text-body text-danger">{standing.reason}</view>}
        {name.render(save)}
        <Group>
          <ValueRow label={t("settings-accounts-user")} value={user} />
          {server && <ValueRow label={t("settings-accounts-server")} value={server} />}
          {drive && <ValueRow label={t("settings-accounts-folder")} value={drive.path} />}
          {usage && <ValueRow label={t("settings-accounts-storage")} value={usage} />}
          {drive && (
            <Row
              label={t("settings-accounts-on-device")}
              detail={
                drive.kept.length
                  ? t("settings-accounts-kept", { count: drive.kept.length })
                  : t("settings-accounts-on-demand")
              }
            />
          )}
        </Group>
        {picked.render()}
        {() => needsPassword() && password.render(save)}
      </Dialog>
    );
  });
