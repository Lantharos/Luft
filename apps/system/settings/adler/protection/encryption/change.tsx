import { Button, ConfirmDialog, Dialog, t } from "@lantharos/kontur";
import { field } from "../../shared/form";
import { perform, step, task } from "../../system/computer/action";
import { showKey } from "./key";

export type Operation =
  | "create"
  | "replace"
  | "remove"
  | "reseal"
  | "request"
  | "enable"
  | "restore"
  | "erase"
  | "retire"
  | "reset"
  | "add"
  | "fingerprint";

export interface Target {
  operation: Operation;
  user: string;
  home?: string;
  /** The person has to keep a recovery key. */
  required?: boolean;
  /** The administrator’s password, once a new account has a name. */
  admin?: string;
}

const details: Partial<Record<Operation, string>> = {
  remove: "remove-warning",
  request: "request-help",
  fingerprint: "fingerprint-help",
  enable: "lockout",
  retire: "archive",
  restore: "restore-help",
  erase: "erase-warning",
  reset: "reset-warning",
  add: "handover",
};

const SHORTEST = 8;
const LONGEST_BYTES = 512;
const usable = (password: string) =>
  [...password].length >= SHORTEST &&
  !/[\r\n\0]/.test(password) &&
  encodeURIComponent(password).replace(/%../g, "_").length < LONGEST_BYTES;

function deleteFiles(user: string, request: object) {
  step(() => {
    const job = task();
    return (
      <ConfirmDialog
        title={t("settings-homes-retire-delete")}
        detail={t("settings-homes-erase-warning", { user })}
        confirm={t("settings-homes-retire-delete")}
        busy={job.busy}
        problem={job.error}
        onConfirm={() => job.run(request)}
        onClose={job.finish}
      />
    );
  });
}

/** Changes an account whose files only its password or recovery key can unlock. */
export function change(target: Target) {
  const { operation, user, home, required, admin } = target;
  const is = (...operations: Operation[]) => operations.includes(operation);
  const title = t("settings-homes-" + operation);
  const naming = is("add") && !admin;
  const own = is("create", "replace", "remove");
  const fresh = is("create", "replace") || (is("add") && required);
  const needsPhrase = is("enable", "reseal", "reset");
  const needsAdmin = !admin && !is("reset", "reseal");
  const setting = is("reset") || !!admin;
  const detail = admin ? "choose-password" : details[operation];
  const label =
    naming || fresh ? t("ui-dialog-continue") : is("fingerprint") ? t("settings-homes-allow-fingerprint") : title;

  step(() => {
    const name = field("settings-homes-name", user);
    const phrase = field(is("reset") ? "settings-homes-user-key" : "settings-homes-key", "", {
      secret: true,
      values: { user },
    });
    const authorization = field("settings-homes-password", admin, { secret: true });
    const theirs = field("settings-homes-their-password", "", { secret: true, values: { user } });
    const password = field("settings-users-password-new", "", {
      secret: true,
      check: () => !usable(password.raw()) && "settings-passphrase-length",
    });
    const again = field("settings-users-password-confirm", "", {
      secret: true,
      check: () => again.raw() !== password.raw() && "settings-users-password-mismatch",
    });
    const job = task();

    const valid = () =>
      (!naming || /^[a-z][a-z0-9_-]{0,31}$/.test(name.get())) &&
      (!needsAdmin || !!authorization.raw()) &&
      (!needsPhrase || !!phrase.get()) &&
      (!is("restore") || !!theirs.raw()) &&
      (!setting || (usable(password.raw()) && password.raw() === again.raw()));

    const submit = (alternative?: "forget-fingerprint" | "delete") => {
      if (!valid() || job.busy()) return;
      if (naming) return change({ ...target, admin: authorization.raw(), user: name.get() });
      const words = phrase.get().split(/\s+/).join(" ");
      const request = {
        action: "home",
        operation: alternative ?? operation,
        user: home ?? user,
        password: own ? authorization.raw() : is("restore") ? theirs.raw() : password.raw(),
        authorization: is("reseal") ? words : own ? "" : authorization.raw(),
        phrase: is("reset", "enable") ? words : "",
      };
      if (alternative === "delete") return deleteFiles(user, request);
      if (fresh)
        return job.run<string>({ action: "generate" }, (key) =>
          showKey({
            title,
            description: t("settings-homes-backup", { user }),
            key,
            verify: true,
            copyable: !admin,
            next: () => perform("settings-homes-" + operation, { ...request, phrase: key }),
          }),
        );
      if (!needsPhrase) return job.run(request);
      job.run<boolean>({ action: "verifyHome", key: words }, (known) => {
        if (known) job.run(request);
        else job.fail(t("settings-homes-check"));
      });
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
        {detail && <view class="text-body text-muted">{t("settings-homes-" + detail, { user })}</view>}
        {fields.map((entry, i) => entry.render(() => submit(), i === 0))}
        {job.problem}
      </Dialog>
    );
  });
}
