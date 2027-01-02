import { Button, closeDialogs, Dialog, t } from "@lantharos/kontur";
import {
  changePrivateHome,
  checkRecoveryKey,
  generateRecoveryKey,
  type HomeChange,
  type HomeOperation,
} from "../../commands";
import { confirm, createJob, step } from "../../shared/dialogs";
import { field } from "../../shared/form";
import { showKey } from "./key";

/** What changing an account starts with. */
export type Operation = Exclude<HomeOperation, "delete" | "forget-fingerprint">;

export interface Target {
  operation: Operation;
  user: string;
  home?: string;
  /** The person has to keep a recovery key. */
  required?: boolean;
  /** The administrator’s password, once a new account has a name. */
  admin?: string;
}

const details = {
  remove: "remove-warning",
  request: "request-help",
  fingerprint: "fingerprint-help",
  enable: "lockout",
  retire: "archive",
  restore: "restore-help",
  erase: "erase-warning",
  reset: "reset-warning",
  add: "handover",
} as const;

const SHORTEST = 8;
const LONGEST_BYTES = 512;
const usable = (password: string) =>
  [...password].length >= SHORTEST &&
  !/[\r\n\0]/.test(password) &&
  encodeURIComponent(password).replace(/%../g, "_").length < LONGEST_BYTES;

function deleteFiles(request: HomeChange) {
  closeDialogs();
  confirm({
    title: t("settings-homes-retire-delete"),
    detail: t("settings-homes-erase-warning", { user: request.user }),
    confirm: t("settings-homes-retire-delete"),
    onConfirm: () => changePrivateHome(request),
  });
}

/** Changes an account whose files only its password or recovery key can unlock. */
export function change(target: Target) {
  const { operation, user, home, required, admin } = target;
  const is = (...operations: Operation[]) => operations.includes(operation);
  const title = t(`settings-homes-${operation}`);
  const naming = is("add") && !admin;
  const own = is("create", "replace", "remove");
  const fresh = is("create", "replace") || (is("add") && required);
  const needsPhrase = is("enable", "reseal", "reset");
  const needsAdmin = !admin && !is("reset", "reseal");
  const setting = is("reset") || !!admin;
  const detail = admin
    ? "choose-password"
    : operation in details
      ? details[operation as keyof typeof details]
      : undefined;
  const label =
    naming || fresh ? t("ui-dialog-continue") : is("fingerprint") ? t("settings-homes-allow-fingerprint") : title;

  step(() => {
    const name = field(t("settings-homes-name"), user);
    const phrase = field(is("reset") ? t("settings-homes-user-key", { user }) : t("settings-homes-key"), "", {
      secret: true,
    });
    const authorization = field(t("settings-homes-password"), admin, { secret: true });
    const theirs = field(t("settings-homes-their-password", { user }), "", { secret: true });
    const password = field(t("settings-users-password-new"), "", {
      secret: true,
      check: () => !usable(password.raw()) && t("settings-passphrase-length"),
    });
    const again = field(t("settings-users-password-confirm"), "", {
      secret: true,
      check: () => again.raw() !== password.raw() && t("settings-users-password-mismatch"),
    });
    const request = (chosen: HomeOperation): HomeChange => {
      const words = phrase.get().split(/\s+/).join(" ");
      return {
        operation: chosen,
        user: home ?? user,
        password: own ? authorization.raw() : is("restore") ? theirs.raw() : password.raw(),
        authorization: is("reseal") ? words : own ? "" : authorization.raw(),
        phrase: is("reset", "enable") ? words : "",
      };
    };
    const job = createJob(async (chosen: HomeOperation) => {
      const wanted = request(chosen);
      if (fresh) {
        const key = await generateRecoveryKey();
        showKey({
          title,
          description: t("settings-homes-backup", { user }),
          key,
          copyable: !admin,
          next: () => changePrivateHome({ ...wanted, phrase: key }),
        });
        return;
      }
      if (needsPhrase && !(await checkRecoveryKey(wanted.phrase || wanted.authorization)))
        throw new Error(t("settings-homes-check"));
      await changePrivateHome(wanted);
      closeDialogs();
    });

    const valid = () =>
      (!naming || /^[a-z][a-z0-9_-]{0,31}$/.test(name.get())) &&
      (!needsAdmin || !!authorization.raw()) &&
      (!needsPhrase || !!phrase.get()) &&
      (!is("restore") || !!theirs.raw()) &&
      (!setting || (usable(password.raw()) && password.raw() === again.raw()));

    const submit = (chosen: HomeOperation = operation) => {
      if (!valid() || job.busy()) return;
      if (naming) change({ ...target, admin: authorization.raw(), user: name.get() });
      else if (chosen === "delete") deleteFiles(request(chosen));
      else job.run(chosen);
    };

    const fields = [
      naming && name,
      needsPhrase && phrase,
      needsAdmin && authorization,
      is("restore") && theirs,
      setting && password,
      setting && again,
    ].filter((entry) => entry !== false);
    const unready = () => job.busy() || !valid();
    return (
      <Dialog
        title={title}
        size="medium"
        onClose={job.finish}
        actions={
          <>
            {admin && (
              <Button
                label={t("settings-navigate-back")}
                disabled={job.busy}
                onClick={() => change({ operation, user, required })}
              />
            )}
            {is("fingerprint") && (
              <Button
                label={t("settings-homes-forget-fingerprint")}
                disabled={unready}
                onClick={() => submit("forget-fingerprint")}
              />
            )}
            {is("retire") && (
              <Button
                destructive
                label={t("settings-homes-retire-delete")}
                disabled={unready}
                onClick={() => submit("delete")}
              />
            )}
            <Button
              label={label}
              primary
              destructive={is("erase", "retire")}
              busy={job.busy}
              disabled={() => !valid()}
              onClick={() => submit()}
            />
          </>
        }
      >
        {detail && <view class="text-body text-muted">{t(`settings-homes-${detail}`, { user })}</view>}
        {fields.map((entry, i) => entry.render(() => submit(), i === 0))}
        {job.problem}
      </Dialog>
    );
  });
}
