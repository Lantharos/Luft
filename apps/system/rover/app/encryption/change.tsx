import { createResource, createSignal } from "@lantharos/adler";
import { Button, Dialog, IconButton, Loading, NavTile, openDialog, Problem, t, Tiles } from "@lantharos/kontur";
import {
  changeLock,
  refresh,
  ways as waysOf,
  type Entry,
  type PasswordChange,
  type SecurityKey,
  type Ways,
} from "../commands.ts";
import { path } from "../folder/entries.ts";
import { addKey } from "./addKey.tsx";
import { AddTile, KeyTile, newPassword } from "./sealed.tsx";
import { unlock } from "./unlock.tsx";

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

export const changeWays = (entry: Entry) =>
  openDialog((close) => {
    const ways = createResource(() => path(entry), waysOf);
    return () => {
      const known = ways();
      if (known) return <Change entry={entry} ways={known} close={close} />;
      return (
        <Dialog title={t("rover-change-lock-title", { name: entry.name })} size="medium" onClose={close}>
          {() => (ways.error() ? <Problem text={ways.error()!.message} /> : <Loading label={entry.name} />)}
        </Dialog>
      );
    };
  });

function Change({ entry, ways, close }: { entry: Entry; ways: Ways; close: () => void }) {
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
      entries: [entry],
      title: t("rover-unlock-title", { name: entry.name }),
      action: t("rover-change-save"),
      run: async (unlocking) => {
        await changeLock(path(entry), unlocking, password(), keys());
        close();
        void refresh();
      },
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
