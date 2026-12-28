import { createSignal } from "@lantharos/adler";
import { Button, Dialog, Scroll, TextField, t } from "@luft/porcelain";
import { jump, navigation } from "../sections/shared";
import { close, openDialog, perform, task } from "./action";
import { showKey } from "./key";
import { size } from "./diagnostics";
import type { Disk } from "./encryption";

type Operation =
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
interface Account {
  userName: string;
  realName: string;
  administrator: boolean;
}
interface People {
  accounts: { me: Account; others: Account[] };
  add: boolean;
}
interface Target {
  operation: Operation;
  user: string;
  home?: string;
  required?: boolean;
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

function change(target: Target) {
  const { operation, user, home, required, admin } = target;
  const title = t("settings-homes-" + operation);
  const adding = operation === "add" && !admin;
  const own = ["create", "replace", "remove"].includes(operation);
  const fresh = operation === "create" || operation === "replace" || (operation === "add" && required);
  const needsPhrase = ["enable", "reseal", "reset"].includes(operation);
  const needsAdmin = !admin && operation !== "reset" && operation !== "reseal";
  const setting = operation === "reset" || !!admin;
  const detail = admin ? "choose-password" : details[operation];
  const action =
    adding || fresh
      ? t("settings-homes-continue")
      : operation === "fingerprint"
        ? t("settings-homes-allow-fingerprint")
        : title;
  openDialog(() => {
    const [name, setName] = createSignal(user);
    const [pass, setPass] = createSignal("");
    const [confirm, repeat] = createSignal("");
    const [phrase, setPhrase] = createSignal("");
    const [authorization, authorize] = createSignal(admin ?? "");
    const job = task();
    const valid = () => {
      if (adding && !/^[a-z][a-z0-9_-]{0,31}$/.test(name())) return false;
      if (needsAdmin && !authorization()) return false;
      if (needsPhrase && !phrase().trim()) return false;
      if (operation === "restore" && !pass()) return false;
      if (!setting) return true;
      return (
        [...pass()].length >= 8 &&
        pass() === confirm() &&
        !/[\r\n\0]/.test(pass()) &&
        encodeURIComponent(pass()).replace(/%../g, "_").length < 512
      );
    };
    const submit = (alternative?: "forget-fingerprint" | "delete") => {
      if (!valid() || job.busy()) return;
      if (adding) return change({ ...target, admin: authorization(), user: name() });
      const entered = phrase().trim().split(/\s+/).join(" ");
      const request = {
        action: "home",
        operation: alternative ?? operation,
        user: home ?? user,
        password: own ? authorization() : pass(),
        authorization: operation === "reseal" ? entered : own ? "" : authorization(),
        phrase: operation === "reset" || operation === "enable" ? entered : "",
      };
      if (fresh) {
        job.run<string>({ action: "generate" }, (key) =>
          showKey({
            title,
            description: t("settings-homes-backup", { user }),
            key,
            verify: true,
            copyable: !admin,
            next: () => perform("settings-homes-" + operation, { ...request, phrase: key }),
          }),
        );
      } else if (needsPhrase) {
        job.run<boolean>({ action: "verifyHome", key: entered }, (ok) => {
          if (ok) job.run(request);
          else job.fail(t("settings-homes-check"));
        });
      } else if (alternative === "delete") {
        openDialog(() => {
          const removal = task();
          return (
            <Dialog
              title={t("settings-homes-retire-delete")}
              onClose={removal.finish}
              actions={
                <Button
                  destructive
                  busy={removal.busy}
                  label={t("settings-homes-retire-delete")}
                  onClick={() => removal.run(request)}
                />
              }
            >
              <view>{t("settings-homes-erase-warning", { user })}</view>
              {removal.message}
            </Dialog>
          );
        });
      } else job.run(request);
    };
    return (
      <Dialog
        title={title}
        width={510}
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
            {operation === "fingerprint" && (
              <Button
                label={t("settings-homes-forget-fingerprint")}
                disabled={() => job.busy() || !valid()}
                onClick={() => submit("forget-fingerprint")}
              />
            )}
            {operation === "retire" && (
              <Button
                destructive
                label={t("settings-homes-retire-delete")}
                disabled={() => job.busy() || !valid()}
                onClick={() => submit("delete")}
              />
            )}
            <Button
              label={action}
              primary
              destructive={operation === "erase"}
              busy={job.busy}
              disabled={() => !valid()}
              onClick={() => submit()}
            />
          </>
        }
      >
        {detail && <view class="text-sm text-muted">{t("settings-homes-" + detail, { user })}</view>}
        {adding && <TextField autoFocus label={t("settings-homes-name")} value={name} onChange={setName} />}
        {needsPhrase && (
          <TextField
            secret
            autoFocus
            label={t(operation === "reset" ? "settings-homes-user-key" : "settings-homes-key", { user })}
            value={phrase}
            onChange={setPhrase}
          />
        )}
        {needsAdmin && (
          <TextField
            secret
            autoFocus={!needsPhrase && !adding}
            label={t("settings-homes-password")}
            value={authorization}
            onChange={authorize}
          />
        )}
        {operation === "restore" && (
          <TextField secret label={t("settings-homes-their-password", { user })} value={pass} onChange={setPass} />
        )}
        {setting && (
          <>
            <TextField
              secret
              autoFocus={!needsPhrase}
              label={t("settings-users-password-new")}
              value={pass}
              onChange={setPass}
            />
            <TextField secret label={t("settings-users-password-confirm")} value={confirm} onChange={repeat} />
            <view class="text-sm text-muted">{t("settings-adler-passphrase-length")}</view>
          </>
        )}
        {job.message}
      </Dialog>
    );
  });
}

function people(disk: Disk, required: boolean, data: People) {
  const { me, others } = data.accounts;
  const trusted = disk.unlock.includes("tpm");
  const hasKey = (account: Account) => disk.recoveryUsers.includes(account.userName);
  const missing = others.filter((item) => !hasKey(item));
  const label = (account: Account) => account.realName || account.userName;
  const option = (operation: Operation, icon: string, user = me.userName, home?: string) =>
    navigation(t("settings-homes-" + operation), icon, () => change({ operation, user, home, required: required || trusted }));
  openDialog(() => (
    <Dialog title={t("settings-homes-title")} onClose={close} width={520}>
      <view class="flex-col h-[370px] min-h-0">
        <Scroll>
          <view class="flex-col">
            <view class="font-semibold">{label(me)}</view>
            {option(hasKey(me) ? "replace" : "create", "key-round")}
            {hasKey(me) && !required && !trusted && option("remove", "trash")}
            {trusted && option("fingerprint", "fingerprint")}
            {me.administrator && (
              <>
                {trusted
                  ? option("reseal", "shield-check")
                  : disk.tpmUnlocks && (
                      <>
                        {!hasKey(me) && <view class="text-sm text-muted">{t("settings-homes-need-key")}</view>}
                        {missing.length > 0 ? (
                          <>
                            <view class="text-sm text-muted">
                              {t("settings-homes-missing", { users: missing.map(label).join(", ") })}
                            </view>
                            {option("request", "messages-square")}
                          </>
                        ) : (
                          hasKey(me) && option("enable", "shield-check")
                        )}
                      </>
                    )}
                {others.map((person) => (
                  <>
                    <view class="font-semibold pt-3">{label(person)}</view>
                    {hasKey(person) && option("reset", "key-round", person.userName)}
                    {option("retire", "user-round", person.userName)}
                  </>
                ))}
                {disk.keptHomes.map((home) => (
                  <>
                    <view class="font-semibold pt-3">{home.user}</view>
                    <view class="text-sm text-muted">{t("settings-homes-kept", { size: size(home.size) })}</view>
                    {data.add && option("restore", "archive-restore", home.user, home.id)}
                    {option("erase", "trash", home.user, home.id)}
                  </>
                ))}
                {data.add && option("add", "users-round", "")}
              </>
            )}
          </view>
        </Scroll>
      </view>
    </Dialog>
  ));
}

export function homes(disk: Disk, required: boolean) {
  return jump(t("settings-homes-title"), () =>
    perform<People>("settings-homes-title", { action: "users" }, (data) => people(disk, required, data)),
  );
}
