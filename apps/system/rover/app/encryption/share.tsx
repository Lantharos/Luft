import { copyText, createResource, createSignal, createTask } from "@lantharos/adler";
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
import {
  ownKey,
  refresh,
  shareEncrypted as shareEncryptedFile,
  type Entry,
  type ShareTo,
  type Unlocking,
} from "../commands.ts";
import { path } from "../folder/entries.ts";
import { Padlock } from "../listing/art/padlock.tsx";
import { Characters, newPassword } from "./sealed.tsx";
import { unlock } from "./unlock.tsx";

/** The key other people encrypt files to for whoever is signed in. */
export const showOwnKey = () =>
  openDialog((close) => {
    const key = createResource(() => true, ownKey);
    const [copied, copy] = createSignal(false);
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
              copyText(key()!);
              copy(true);
            }}
          />
        )}
      >
        <view class="text-body text-muted">{t("rover-my-key-description")}</view>
        <Problem text={() => key.error()?.message} />
        {() =>
          !key.error() && (
            <view class="flex-col rounded-group bg-raised h-40 overflow-hidden">
              {() =>
                key() ? (
                  <Scroll>
                    <view class="p-4">
                      <Characters text={key()!} size={8} />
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

export const shareEncrypted = (entry: Entry) => openDialog((close) => <Share entry={entry} close={close} />);

function Share({ entry, close }: { entry: Entry; close: () => void }) {
  const password = newPassword();
  const [toPerson, choose] = createSignal(false);
  const [recipient, write] = createSignal("");
  const ready = () => (toPerson() ? !!recipient().trim() : password.ready());
  /** Saves the copy, and gives whether a place for it was picked. */
  async function save(unlocking: Unlocking | null = null) {
    const to: ShareTo = toPerson()
      ? { kind: "person", recipient: recipient().trim() }
      : { kind: "password", password: password.value() };
    const saved = await shareEncryptedFile(path(entry), unlocking, to);
    if (!saved) return false;
    close();
    void refresh();
  }
  const job = createTask(save);
  const submit = () => {
    if (!ready() || job.busy()) return;
    if (!entry.locked) return void job.run();
    unlock({
      entries: [entry],
      title: t("rover-unlock-title", { name: entry.name }),
      action: t("rover-share-save"),
      run: save,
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
      <Problem text={() => job.error()?.message} />
    </Dialog>
  );
}
