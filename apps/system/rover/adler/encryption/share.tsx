import { copyText, createSignal } from "@lantharos/adler";
import {
  Button,
  colors,
  Dialog,
  Icon,
  Labelled,
  Loading,
  openDialog,
  OptionTile,
  Problem,
  Scroll,
  t,
  TextField,
  Tiles,
} from "@lantharos/kontur";
import { path, task } from "../connections/state.tsx";
import { Padlock } from "../listing/padlock.tsx";
import type { Browser, Entry } from "../model.ts";
import { Characters, newPassword } from "./sealed.tsx";
import type { Unlocked } from "./types.ts";
import { unlock } from "./unlock.tsx";

/** The key other people encrypt files to for whoever is signed in. */
export const showOwnKey = () =>
  openDialog((close) => {
    const job = task("vault");
    const [key, show] = createSignal("");
    const [copied, copy] = createSignal(false);
    job.run<string>({ action: "mine" }, show);
    return (
      <Dialog
        size="medium"
        title={t("rover-my-key-title")}
        onClose={close}
        actions={() => (
          <Button
            primary
            label={t(copied() ? "rover-my-key-copied" : "rover-my-key-copy")}
            disabled={() => !key()}
            onClick={() => {
              copyText(key());
              copy(true);
            }}
          />
        )}
      >
        <view class="text-body text-muted">{t("rover-my-key-description")}</view>
        <Problem text={job.error} />
        {() =>
          !job.error() && (
            <view class="flex-col rounded-group bg-raised h-40 overflow-hidden">
              {() =>
                key() ? (
                  <Scroll>
                    <view class="p-4">
                      <Characters text={key()} size={8} />
                    </view>
                  </Scroll>
                ) : (
                  <Loading label={t("rover-my-key-title")} />
                )
              }
            </view>
          )
        }
      </Dialog>
    );
  });

export const shareEncrypted = (app: Browser, entry: Entry) =>
  openDialog((close) => <Share app={app} entry={entry} close={close} />);

function Share({ app, entry, close }: { app: Browser; entry: Entry; close: () => void }) {
  const job = task("vault");
  const password = newPassword();
  const [toPerson, choose] = createSignal(false);
  const [recipient, write] = createSignal("");
  const ready = () => (toPerson() ? !!recipient().trim() : password.ready());
  const submit = () => {
    if (!ready() || job.busy()) return;
    const to = toPerson()
      ? { kind: "person", recipient: recipient().trim() }
      : { kind: "password", password: password.value() };
    const save =
      (done: () => void): Unlocked =>
      (unlocking, job) =>
        job.run<boolean>({ action: "share", path: path(entry), unlocking, to }, (saved) => {
          if (!saved) return;
          done();
          close();
          app.reload();
        });
    if (entry.locked)
      unlock({
        app,
        entries: [entry],
        title: t("rover-unlock-title", { name: entry.name }),
        action: t("rover-share-save"),
        run: save,
      });
    else
      job.run<boolean>({ action: "share", path: path(entry), unlocking: null, to }, (saved) => {
        if (!saved) return;
        close();
        app.reload();
      });
  };
  return (
    <Dialog
      size="medium"
      title={t("rover-share-title", { name: entry.name })}
      onClose={() => !job.busy() && close()}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} disabled={job.busy} onClick={close} />
          <Button primary label={t("rover-share-save")} disabled={() => !ready()} busy={job.busy} onClick={submit} />
        </>
      }
    >
      <Tiles>
        <OptionTile label={t("rover-share-password")} selected={() => !toPerson()} onClick={() => choose(false)}>
          <Padlock />
        </OptionTile>
        <OptionTile label={t("rover-share-person")} selected={toPerson} onClick={() => choose(true)}>
          <view class="h-14 items-center">
            <Icon name="user" size={44} color={colors.muted} />
            <Icon name="key-round" size={30} color={colors.accent} />
          </view>
        </OptionTile>
      </Tiles>
      {() =>
        toPerson() ? (
          <>
            <Labelled label={t("rover-share-person-field")}>
              <TextField
                autoFocus
                label={t("rover-share-person-field")}
                placeholder="age1…"
                value={recipient}
                onChange={write}
                onSubmit={submit}
              />
            </Labelled>
            <view>
              <Button icon="key-round" label={t("rover-share-my-key")} onClick={showOwnKey} />
            </view>
          </>
        ) : (
          password.fields(submit, true)
        )
      }
      <Problem text={job.error} />
    </Dialog>
  );
}
