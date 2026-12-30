import { createSignal, post } from "@lantharos/adler";
import { Button, Dialog, IconButton, NavItem, Spinner, t, type MenuItem } from "@luft/kontur";
import type { Browser, Entry } from "../model.ts";
import { holding } from "./drives.tsx";
import { Enroll, field, options, PersonalKey, recovery, type SecurityKey, type Ways } from "./keys.tsx";
import { close, folders, item, Message, path, show, task, uri } from "./state.tsx";

type Action = "encrypt" | "decrypt" | "open" | "share" | "change";
type Way = "password" | "key" | "recovery" | "mine";
interface Opened {
  kind: "file" | "folder";
  path: string;
}

function edit(action: Action, entries: Entry[]) {
  const first = entries[0]!;
  const paths = entries.map(path);
  const file = paths[0]!;
  const name = first.name;
  const count = entries.length;
  const title = t(
    {
      encrypt: count === 1 ? "rover-encrypt-title-one" : "rover-encrypt-title",
      decrypt: "rover-decrypt-title",
      open: first.directory ? "rover-unlock-vault-title" : "rover-unlock-title",
      share: "rover-share-title",
      change: "rover-change-lock-title",
    }[action],
    { name, count },
  );
  const submitLabel = t(
    {
      encrypt: "rover-encrypt",
      decrypt: "rover-decrypt",
      open: "rover-unlock",
      share: "rover-share-save",
      change: "rover-change-save",
    }[action],
  );
  show((app) => {
    const job = task("vault");
    const [ways, known] = createSignal<Ways | null>(null);
    const [way, select] = createSignal<Way>("password");
    const [secret, enter] = createSignal("");
    const [password, write] = createSignal("");
    const [again, repeat] = createSignal("");
    const [recipient, setRecipient] = createSignal("");
    const [shareWithKey, share] = createSignal(false);
    const [adding, enroll] = createSignal(false);
    const [keys, update] = createSignal<SecurityKey[]>([]);
    const [remove, drop] = createSignal(false);
    const [newPassword, change] = createSignal(false);
    const protect = action === "encrypt" || action === "change";
    if (first.locked)
      job.run<Ways>({ action: "ways", path: file }, (result) => {
        update(result.keys);
        select(
          result.sharedKey
            ? "mine"
            : result.password || result.sharedPassword
              ? "password"
              : result.keys.length
                ? "key"
                : "recovery",
        );
        known(result);
      });
    const wantsPassword = () =>
      action === "encrypt" ||
      (action === "share" && !shareWithKey()) ||
      (action === "change" && (newPassword() || !ways()?.password));
    const mismatch = () => wantsPassword() && password() !== again();
    function invalid() {
      if (first.locked && !ways()) return true;
      if (first.locked && (way() === "password" || way() === "recovery") && !secret()) return true;
      if (mismatch()) return true;
      if (action === "share") return shareWithKey() ? !recipient().trim() : !password();
      if (protect && !keys().length) return wantsPassword() ? !password() : remove();
      return false;
    }
    function finish() {
      close();
      app.reload();
    }
    function submit() {
      if (invalid() || job.busy()) return;
      const unlocking = first.locked
        ? {
            password: { kind: "password", password: secret() },
            key: { kind: "key", pin: secret() || null },
            recovery: { kind: "recovery", key: secret().trim() },
            mine: { kind: "mine" },
          }[way()]
        : null;
      switch (action) {
        case "open":
          return job.run<Opened>({ action, path: file, unlocking, token: null }, (opened) => {
            close();
            if (opened.kind === "folder") app.visit(uri(opened.path));
            else app.reload();
          });
        case "decrypt":
          return job.run({ action, paths, unlocking }, finish);
        case "encrypt":
          return job.run<string | null>({ action, paths, password: password() || null, keys: keys() }, (key) => {
            app.reload();
            if (key) recovery(key, paths);
            else close();
          });
        case "change": {
          const next =
            wantsPassword() && password()
              ? { kind: "set", password: password() }
              : { kind: remove() ? "remove" : "keep" };
          return job.run({ action, path: file, unlocking, password: next, keys: keys() }, finish);
        }
        case "share": {
          const to = shareWithKey()
            ? { kind: "person", recipient: recipient().trim() }
            : { kind: "password", password: password() };
          return job.run<boolean>({ action, path: file, unlocking, to }, (saved) => {
            if (saved) finish();
          });
        }
      }
    }
    function cancel() {
      if (job.busy() && way() === "key") post("rover.cancelKey", null);
      else job.finish();
    }
    function modes(w: Ways) {
      const modes: Way[] = [];
      if (w.password || w.sharedPassword) modes.push("password");
      if (w.keys.length) modes.push("key");
      if (w.recovery) modes.push("recovery");
      return (
        <view class="flex-col gap-2">
          {modes.length > 1 && (
            <view class="items-center gap-1">
              <view class="grow text-body font-medium">{() => t("rover-unlock-" + way())}</view>
              {modes.map((mode) => (
                <IconButton
                  icon={{ password: "lock", key: "security-key", recovery: "key-round", mine: "key-round" }[mode]}
                  label={t("rover-unlock-" + mode)}
                  selected={() => way() === mode}
                  disabled={job.busy}
                  onClick={() => {
                    enter("");
                    select(mode);
                    job.fail("");
                  }}
                />
              ))}
            </view>
          )}
          {() =>
            way() === "password"
              ? field(
                  action === "change" ? "rover-vault-input-current" : "rover-unlock-password",
                  secret,
                  enter,
                  submit,
                  true,
                )
              : way() === "recovery"
                ? field("rover-unlock-recovery", secret, enter, submit, true)
                : way() === "key" && (
                    <view class="flex-col gap-2">
                      {w.keys.some((k) => k.pin) && field("rover-key-pin", secret, enter, submit, true)}
                      <view class="text-body text-muted">
                        {() => t(job.busy() ? "rover-key-touch" : "rover-key-plug-in")}
                      </view>
                    </view>
                  )
          }
        </view>
      );
    }
    return () =>
      adding() ? (
        <Enroll
          cancel={() => enroll(false)}
          added={(key) => {
            update((keys) => [...keys, key]);
            enroll(false);
          }}
        />
      ) : (
        <Dialog
          title={title}
          size="medium"
          onClose={cancel}
          actions={
            <>
              <Button label={t("ui-dialog-cancel")} onClick={cancel} disabled={() => job.busy() && way() !== "key"} />
              <Button primary label={submitLabel} disabled={invalid} busy={job.busy} onClick={submit} />
            </>
          }
        >
          {() => first.locked && !ways() && job.busy() && <Spinner />}
          {() => ways() && modes(ways()!)}
          {() =>
            action === "change" &&
            ways()?.password && (
              <view class="items-center gap-1">
                <NavItem
                  label={t("rover-change-password")}
                  icon="pencil"
                  selected={newPassword}
                  onClick={() => {
                    drop(false);
                    change(!newPassword());
                  }}
                />
                <NavItem
                  label={t("rover-change-password-remove")}
                  icon="x"
                  selected={remove}
                  onClick={() => {
                    change(false);
                    drop(!remove());
                  }}
                />
              </view>
            )
          }
          {action === "share" && (
            <view class="items-center gap-2">
              <NavItem
                label={t("rover-share-password")}
                icon="lock"
                selected={() => !shareWithKey()}
                onClick={() => share(false)}
              />
              <NavItem
                label={t("rover-share-person")}
                icon="key-round"
                selected={shareWithKey}
                onClick={() => share(true)}
              />
            </view>
          )}
          {() =>
            shareWithKey() && (
              <>
                {field("rover-share-person-field", recipient, setRecipient, submit, true, false)}
                <PersonalKey job={job} />
              </>
            )
          }
          {() =>
            wantsPassword() && (
              <view class="flex-col gap-2">
                {field("rover-encrypt-password", password, write, submit, !first.locked)}
                {field("rover-encrypt-confirm", again, repeat, submit)}
              </view>
            )
          }
          {protect && (
            <view class="flex-col">
              {() =>
                keys().map((key) => (
                  <view class="items-center gap-2 px-2">
                    <view class="grow min-w-0 truncate">{key.name || t("rover-key-unnamed")}</view>
                    <IconButton
                      icon="x"
                      label={t("rover-key-remove", { name: key.name })}
                      disabled={job.busy}
                      onClick={() => update((keys) => keys.filter((k) => k !== key))}
                    />
                  </view>
                ))
              }
              <NavItem
                icon="security-key"
                label={t("rover-encrypt-add-key")}
                onClick={() => {
                  if (!job.busy()) enroll(true);
                }}
              />
            </view>
          )}
          <Message
            text={() =>
              job.error() || (mismatch() && again().length >= password().length ? t("rover-encrypt-mismatch") : "")
            }
          />
        </Dialog>
      );
  });
}

export function unlock(entry: Entry) {
  edit("open", [entry]);
}

function lock(folder: string) {
  show((app) => {
    const job = task("vault");
    const run = () =>
      job.run({ action: "lock", path: folder }, () => {
        close();
        const current = path({ uri: app.location() ?? "" });
        if (current === folder || current.startsWith(folder + "/"))
          app.visit(uri(folder.slice(0, folder.lastIndexOf("/")) || "/"));
        else app.reload();
      });
    run();
    return (
      <Dialog
        title={t("rover-vault-lock-now", { name: folder.split("/").at(-1)! })}
        onClose={job.finish}
        actions={<Button primary label={t("rover-menu-lock")} busy={job.busy} onClick={run} />}
      >
        <Message text={job.error} />
      </Dialog>
    );
  });
}

export function vaultItems(app: Browser, entries: Entry[]): MenuItem[] {
  if (app.virtual()) return [];
  const open = folders() ?? [];
  if (!entries.length) {
    const current = path({ uri: app.location() ?? "" });
    const folder = open.find((p) => current === p || current.startsWith(p + "/"));
    if (!folder) return [];
    return [item("rover-menu-lock", "lock", () => lock(folder)), item("rover-vault-settings", "key-round", options)];
  }
  const paths = entries.map(path);
  if (paths.some((p) => !p || holding(p))) return [];
  const result: MenuItem[] = [];
  const one = entries.length === 1;
  if (paths.some((p) => open.includes(p))) return one ? [item("rover-menu-lock", "lock", () => lock(paths[0]!))] : [];
  if (entries.every((e) => e.locked)) {
    result.push(item("rover-menu-decrypt", "lock-open", () => edit("decrypt", entries)));
    if (one) result.push(item("rover-menu-change-lock", "key-round", () => edit("change", entries)));
  } else if (entries.every((e) => !e.locked))
    result.push(item("rover-menu-encrypt", "lock", () => edit("encrypt", entries)));
  if (one && !entries[0]!.directory)
    result.push(item("rover-menu-share-encrypted", "send", () => edit("share", entries)));
  return result;
}
