import { createSignal } from "@lantharos/adler";
import { Button, Dialog, IconButton, Loading, NavTile, openDialog, t, Tiles } from "@lantharos/kontur";
import { path, task } from "../connections/state.tsx";
import type { Browser, Entry } from "../model.ts";
import { addKey } from "./addKey.tsx";
import { AddTile, KeyTile, newPassword, Problem } from "./sealed.tsx";
import type { SecurityKey, Ways } from "./types.ts";
import { unlock } from "./unlock.tsx";

type PasswordChange = { kind: "keep" } | { kind: "set"; password: string } | { kind: "remove" };

const choosePassword = (title: string, choose: (password: string) => void) =>
  openDialog((close) => {
    const password = newPassword();
    const submit = () => {
      if (!password.ready()) return;
      choose(password.value());
      close();
    };
    return (
      <Dialog
        title={title}
        onClose={close}
        actions={
          <>
            <Button label={t("ui-dialog-cancel")} onClick={close} />
            <Button primary label={t("rover-continue")} disabled={() => !password.ready()} onClick={submit} />
          </>
        }
      >
        {password.fields(submit, true)}
      </Dialog>
    );
  });

export const changeWays = (app: Browser, entry: Entry) =>
  openDialog((close) => {
    const job = task("vault");
    const [ways, learn] = createSignal<Ways | null>(null);
    job.run<Ways>({ action: "ways", path: path(entry) }, learn);
    return () => {
      const known = ways();
      if (known) return <Change app={app} entry={entry} ways={known} close={close} />;
      return (
        <Dialog title={t("rover-change-lock-title", { name: entry.name })} size="medium" onClose={close}>
          {() => (job.error() ? <Problem text={job.error} /> : <Loading label={entry.name} />)}
        </Dialog>
      );
    };
  });

function Change({ app, entry, ways, close }: { app: Browser; entry: Entry; ways: Ways; close: () => void }) {
  const title = t("rover-change-lock-title", { name: entry.name });
  const [password, setPassword] = createSignal<PasswordChange>({ kind: "keep" });
  const [keys, setKeys] = createSignal(ways.keys);
  const hasPassword = () => password().kind === "set" || (password().kind === "keep" && ways.password);
  const changed = () =>
    password().kind !== "keep" ||
    keys().length !== ways.keys.length ||
    keys().some((key, i) => key.credential !== ways.keys[i]!.credential);
  const ready = () => changed() && (hasPassword() || keys().length > 0);
  const save = () =>
    unlock({
      app,
      entries: [entry],
      title: t("rover-unlock-title", { name: entry.name }),
      action: t("rover-change-save"),
      run: (done) => (unlocking, job) =>
        job.run({ action: "change", path: path(entry), unlocking, password: password(), keys: keys() }, () => {
          done();
          close();
          app.reload();
        }),
    });
  const set = (label: string) => choosePassword(label, (password) => setPassword({ kind: "set", password }));
  const passwordTile = () =>
    hasPassword() ? (
      <NavTile
        icon="lock"
        label={t("rover-change-password-set")}
        trailing={
          <view class="items-center">
            <IconButton
              icon="pencil"
              label={t("rover-change-password")}
              onClick={() => set(t("rover-change-password"))}
            />
            <IconButton
              icon="x"
              label={t("rover-key-remove", { name: t("rover-change-password-set") })}
              onClick={() => setPassword({ kind: "remove" })}
            />
          </view>
        }
      />
    ) : (
      <AddTile label={t("rover-change-password-add")} onClick={() => set(t("rover-change-password-add"))} />
    );
  const without = (key: SecurityKey) => setKeys((keys) => keys.filter((other) => other !== key));
  return (
    <Dialog
      size="medium"
      title={title}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={close} />
          <Button primary label={t("rover-change-save")} disabled={() => !ready()} onClick={save} />
        </>
      }
    >
      {() => (
        <Tiles>
          {[
            passwordTile(),
            ...keys().map((key) => <KeyTile of={key} remove={() => without(key)} />),
            <AddTile label={t("rover-encrypt-add-key")} onClick={() => addKey(setKeys)} />,
          ]}
        </Tiles>
      )}
    </Dialog>
  );
}
