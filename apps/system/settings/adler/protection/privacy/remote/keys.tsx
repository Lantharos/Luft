import { copyText } from "@lantharos/adler";
import { Button, Dialog, Group, IconButton, openDialog, Row, Section, t } from "@lantharos/kontur";
import { Action, confirm } from "../../../shared/dialogs";
import { field } from "../../../shared/form";
import type { AuthorizedKey, RemoteLogin } from "../types";

export const text = (name: string, values?: Record<string, string>) => t("settings-remote-login-" + name, values);

const CopyFingerprint = ({ fingerprint }: { fingerprint: string }) => (
  <IconButton icon="copy" label={text("key-copy-fingerprint")} onClick={() => copyText(fingerprint)} />
);

const add = () =>
  openDialog((close) => {
    const key = field("settings-remote-login-key");
    return (
      <Dialog
        title={text("key-add-title")}
        onClose={close}
        size="medium"
        actions={
          <>
            <Action<string | null>
              label={text("key-choose")}
              op="chooseKey"
              done={(value) => {
                if (value) key.set(value);
              }}
            />
            <Action
              label={text("key-add-button")}
              op="addKey"
              data={() => ({ key: key.get() })}
              primary
              disabled={() => !key.get()}
              done={close}
            />
          </>
        }
      >
        <view class="text-body text-muted">{text("key-add-description")}</view>
        {key.render(undefined, true)}
      </Dialog>
    );
  });

function remove(name: string, fingerprint: string) {
  confirm({
    title: text("key-remove-title", { name }),
    detail: text("key-remove-description"),
    confirm: t("settings-protection-remove"),
    op: "removeKey",
    data: fingerprint,
  });
}

export function AuthorizedKeys({ keys, editable }: { keys: AuthorizedKey[]; editable: boolean }) {
  return (
    <Section
      title={text("keys")}
      action={editable && <Button icon="plus" label={text("key-add")} onClick={add} />}
    >
      {keys.length > 0 && (
        <Group>
          {keys.map(({ comment, kind, fingerprint }) => {
            const name = comment || text("key-unnamed");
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
    <Dialog title={text("host-keys")} size="large" onClose={close}>
      <view class="text-body text-muted">{text("host-keys-explained")}</view>
      <Group>
        {hostKeys.map(({ kind, fingerprint }) => (
          <Row label={kind} detail={fingerprint}>
            <CopyFingerprint fingerprint={fingerprint} />
          </Row>
        ))}
      </Group>
    </Dialog>
  ));
