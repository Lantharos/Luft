import { createSignal, feed } from "@lantharos/adler";
import { bytes, Button, Dialog, Icon, IconButton, MenuPopup, TextField, colors, t } from "@luft/porcelain";
import { navigation } from "../sections/shared";
import { Group, heading } from "../controls";
import type { Users, User } from "../../src/lib/bindings";
import { openDialog, perform, task } from "./action";
import { showKey } from "./key";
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
      ? t("ui-dialog-continue")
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
                  primary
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
            {operation === "fingerprint" && (
              <Button
                label={t("settings-homes-forget-fingerprint")}
                disabled={() => job.busy() || !valid()}
                onClick={() => submit("forget-fingerprint")}
              />
            )}
            {operation === "retire" && (
              <Button
                primary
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
            <view class="text-sm text-muted">{t("settings-passphrase-length")}</view>
          </>
        )}
        {job.message}
      </Dialog>
    );
  });
}

export function homes(disk: Disk, required: boolean, { me, others }: Users) {
  const trusted = disk.unlock.includes("tpm");
  const hasKey = (account: User) => disk.recoveryUsers.includes(account.userName);
  const missing = others.filter((item) => !hasKey(item));
  const label = (account: User) => account.realName || account.userName;

  const option = (operation: Operation, icon: string, user = me.userName, home?: string) =>
    navigation(t("settings-homes-" + operation), icon, () =>
      change({ operation, user, home, required: required || trusted }),
    );
  const needsTrust = disk.secureBootChanged || disk.tpmRefused;
  const setup = me.administrator && !trusted && disk.tpmUnlocks;
  const startup = () => {
    if (trusted) return me.administrator && needsTrust && option("reseal", "shield-check");
    if (!setup) return;
    if (!missing.length) return hasKey(me) && option("enable", "shield-check");
    return (
      <>
        <view class="text-sm text-muted py-2">
          {t("settings-homes-missing", { users: missing.map(label).join(", ") })}
        </view>
        {option("request", "messages-square")}
      </>
    );
  };
  return (
    <>
      {heading("settings-homes-title")}
      <Group>
        <view class="gap-3 py-3 items-center">
          <Icon
            name={trusted && needsTrust ? "shield-alert" : trusted ? "shield-check" : "lock-keyhole"}
            color={colors.accent}
            size={18}
          />
          <view class="grow min-w-0 flex-col gap-1">
            <view class="font-semibold">
              {t(trusted ? "settings-homes-trusted-on" : "settings-homes-password-unlock")}
            </view>
            <view class="text-sm text-muted">
              {t(
                trusted
                  ? "settings-homes-trusted"
                  : setup && !hasKey(me)
                    ? "settings-homes-need-key"
                    : "settings-homes-signed-in",
              )}
            </view>
          </view>
          {trusted && me.administrator && !needsTrust && (
            <AccountMenu actions={[{ operation: "reseal", user: me.userName }]} />
          )}
        </view>
        {option(hasKey(me) ? "replace" : "create", "key-round")}
        {hasKey(me) && !required && !trusted && option("remove", "trash")}
        {startup()}
        {trusted && option("fingerprint", "fingerprint")}
      </Group>
    </>
  );
}

function AccountMenu({ actions }: { actions: Target[] }) {
  const [shown, show] = createSignal(false);
  const [highlight, pick] = createSignal(0);
  const close = () => show(false);
  const choose = (target: Target) => {
    close();
    change(target);
  };
  return (
    <view class="shrink-0">
      <IconButton icon="ellipsis" label={t("settings-more")} onClick={() => show(!shown())} />
      {() =>
        shown() && (
          <MenuPopup
            side="bottom"
            align="end"
            width={245}
            gap={4}
            onClose={close}
            onKey={({ key }) => {
              if (key === "Escape") return close();
              if (key === "Return" || key === "KP_Enter") return choose(actions[highlight()]);
              if (key === "Up" || key === "Down")
                pick((highlight() + (key === "Down" ? 1 : -1) + actions.length) % actions.length);
            }}
          >
            {actions.map((target, i) => {
              const label = t("settings-homes-" + target.operation + "-open");
              return (
                <view
                  class="items-center min-h-9 px-3 py-2 text-sm hover:bg-hover rounded-[10px]"
                  style={() => ({ background: highlight() === i ? colors.selected : undefined })}
                  onHover={(over) => {
                    if (over) pick(i);
                  }}
                  accessibility={{ role: "menuitem", label }}
                  onClick={() => choose(target)}
                >
                  {label}
                </view>
              );
            })}
          </MenuPopup>
        )
      }
    </view>
  );
}

export function administration(disk: Disk, required: boolean) {
  const add = feed<boolean>("settings.users.add")();
  const protectedKey = required || disk.unlock.includes("tpm");
  return {
    add: add && (
      <Button
        label={t("settings-homes-add-open")}
        onClick={() => change({ operation: "add", user: "", required: protectedKey })}
      />
    ),
    controls(user: string) {
      const actions: Target[] = [];
      if (disk.recoveryUsers.includes(user)) actions.push({ operation: "reset", user });
      actions.push({ operation: "retire", user });
      return <AccountMenu actions={actions} />;
    },
    kept: disk.keptHomes.map(({ user, id: home, size }) => {
      const actions: Target[] = [];
      if (add) actions.push({ operation: "restore", user, home });
      actions.push({ operation: "erase", user, home });
      return (
        <view class="items-center gap-3 py-2">
          <view class="size-8 rounded-full items-center justify-center bg-selected">
            <Icon name="archive-restore" size={16} />
          </view>
          <view class="grow min-w-0 flex-col">
            <view class="text-sm truncate">{user}</view>
            <view class="text-[13px] text-muted">{t("settings-homes-kept", { size: bytes(size) })}</view>
          </view>
          <AccountMenu actions={actions} />
        </view>
      );
    }),
  };
}
