import { copyText } from "@lantharos/adler";
import { Button, Dialog, Group, IconButton, openDialog, Row, Section, t } from "@lantharos/kontur";
import {
  addAuthorizedKey,
  chooseAuthorizedKey,
  removeAuthorizedKey,
  type AuthorizedKey,
  type RemoteLogin,
} from "../../../commands";
import { Action, confirm } from "../../../shared/dialogs";
import { field } from "../../../shared/form";

const CopyFingerprint = ({ fingerprint }: { fingerprint: string }) => (
  <IconButton
    icon="copy"
    label={t("settings-remote-login-key-copy-fingerprint")}
    onClick={() => copyText(fingerprint)}
  />
);

const add = () =>
  openDialog((close) => {
    const key = field(t("settings-remote-login-key"));
    return (
      <Dialog
        title={t("settings-remote-login-key-add-title")}
        onClose={close}
        size="medium"
        actions={
          <>
            <Action
              label={t("settings-remote-login-key-choose")}
              onClick={async () => {
                const chosen = await chooseAuthorizedKey();
                if (chosen) key.set(chosen);
              }}
            />
            <Action
              primary
              label={t("settings-remote-login-key-add-button")}
              disabled={() => !key.get()}
              onClick={async () => {
                await addAuthorizedKey(key.get());
                close();
              }}
            />
          </>
        }
      >
        <view class="text-body text-muted">{t("settings-remote-login-key-add-description")}</view>
        {key.render(undefined, true)}
      </Dialog>
    );
  });

function remove(name: string, fingerprint: string) {
  confirm({
    title: t("settings-remote-login-key-remove-title", { name }),
    detail: t("settings-remote-login-key-remove-description"),
    confirm: t("settings-protection-remove"),
    onConfirm: () => removeAuthorizedKey(fingerprint),
  });
}

export function AuthorizedKeys({ keys, editable }: { keys: AuthorizedKey[]; editable: boolean }) {
  return (
    <Section
      title={t("settings-remote-login-keys")}
      action={editable && <Button icon="plus" label={t("settings-remote-login-key-add")} onClick={add} />}
    >
      {keys.length > 0 && (
        <Group>
          {keys.map(({ comment, kind, fingerprint }) => {
            const name = comment || t("settings-remote-login-key-unnamed");
            return (
              <Row icon="key-round" label={name} detail={kind + " · " + fingerprint}>
                <CopyFingerprint fingerprint={fingerprint} />
                <Button label={t("settings-protection-remove")} onClick={() => remove(name, fingerprint)} />
              </Row>
            );
          })}
        </Group>
      )}
    </Section>
  );
}

/** What a device sees the first time it connects. */
export const showHostKeys = ({ hostKeys }: RemoteLogin) =>
  openDialog((close) => (
    <Dialog title={t("settings-remote-login-host-keys")} size="large" onClose={close}>
      <view class="text-body text-muted">{t("settings-remote-login-host-keys-explained")}</view>
      <Group>
        {hostKeys.map(({ kind, fingerprint }) => (
          <Row label={kind} detail={fingerprint}>
            <CopyFingerprint fingerprint={fingerprint} />
          </Row>
        ))}
      </Group>
    </Dialog>
  ));
