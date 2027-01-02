import { createTask } from "@lantharos/adler";
import { Button, createNewPassword, Dialog, openDialog, t, Problem } from "@lantharos/kontur";
import { changePassword, type PasswordOutcome, type User } from "../../../commands";
import { field } from "../../../shared/form";

/** Says why a password wasn’t changed, unless it was. */
function problemOf(outcome: PasswordOutcome) {
  if (outcome === "changed") return undefined;
  if (outcome === "wrongPassword") return t("settings-users-password-wrong");
  if (outcome.wait !== undefined) return t("settings-users-password-wait", { seconds: outcome.wait });
  return t(`settings-users-password-${outcome.tooWeak}`);
}

export const passwordTitle = ({ hasPassword }: User) =>
  t(hasPassword ? "settings-users-password-change-title" : "settings-users-password-set-title");

export const askForPassword = (user: User) =>
  openDialog((close) => {
    const { hasPassword, userName, realName } = user;
    const names = [userName, ...realName.split(/\s+/)];
    const old = field(t("settings-users-password-current"), "", { secret: true });
    const password = createNewPassword({
      label: t("settings-users-password-new"),
      confirm: t("settings-users-password-confirm"),
      mismatch: t("settings-users-password-mismatch"),
      names,
    });
    const { busy, run, error } = createTask(async () => {
      const problem = problemOf(await changePassword(hasPassword ? old.raw() : null, password.value()));
      if (problem) throw new Error(problem);
      close();
    });
    const ready = () => (!hasPassword || !!old.raw()) && password.ready();
    const save = () => {
      if (ready() && !busy()) void run();
    };
    return (
      <Dialog
        title={passwordTitle(user)}
        onClose={close}
        actions={
          <Button label={t("settings-users-save")} busy={busy} primary disabled={() => !ready()} onClick={save} />
        }
      >
        {hasPassword && old.render(save, true)}
        {password.fields(save, !hasPassword)}
        <Problem text={() => error()?.message} />
      </Dialog>
    );
  });
