import { copyText, createSignal } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Group,
  IconButton,
  LinkRow,
  openDialog,
  Row,
  Section,
  Segmented,
  SwitchRow,
  t,
} from "@lantharos/kontur";
import {
  confirmSshKey,
  generateSshKey,
  keyring,
  loadSshKey,
  readSshPublicKey,
  removeSshKey,
  type Keyring,
  type SshKey,
} from "../../../commands";
import { SystemSwitch } from "../../../shared/controls";
import { Action, confirm } from "../../../shared/dialogs";
import { field } from "../../../shared/form";
import { timestamp } from "../../../shared/time";

const kinds = { ed25519: "Ed25519", "mldsa44-ed25519": "ML-DSA-44 + Ed25519", ecdsa: "ECDSA" };
const made = ["ed25519", "mldsa44-ed25519"] as const;

const createKey = (hasChip: boolean) =>
  openDialog((close) => {
    const name = field(t("settings-passwords-ssh-name"));
    const [chip, keepInChip] = createSignal(hasChip);
    const [kind, pick] = createSignal<(typeof made)[number]>("ed25519");
    return (
      <Dialog
        title={t("settings-passwords-ssh-add-title")}
        onClose={close}
        size="medium"
        actions={
          <Action
            primary
            label={t("settings-passwords-ssh-add")}
            disabled={() => !name.get()}
            onClick={async () => {
              await generateSshKey(name.get(), chip() ? "chip" : kind());
              close();
            }}
          />
        }
      >
        <view class="text-body text-muted">{t("settings-passwords-ssh-add-description")}</view>
        {name.render(undefined, true)}
        {hasChip && (
          <Group>
            <SwitchRow
              label={t("settings-passwords-ssh-chip")}
              detail={t("settings-passwords-ssh-chip-description")}
              checked={chip}
              onChange={keepInChip}
            />
          </Group>
        )}
        {() =>
          !chip() && (
            <view class="flex-col gap-2.5">
              <Segmented
                label={t("settings-passwords-ssh-type")}
                value={kind}
                options={made.map((id) => [id, kinds[id]] as const)}
                onChange={pick}
              />
              {() =>
                kind() === "mldsa44-ed25519" && (
                  <view class="text-caption text-muted">{t("settings-passwords-ssh-type-hybrid")}</view>
                )
              }
            </view>
          )
        }
      </Dialog>
    );
  });

const showKey = (key: SshKey) =>
  openDialog((close) => {
    const { fingerprint, loaded, chip, kind, added } = key;
    const name = key.name || t("settings-passwords-ssh-unnamed");
    const detail = [
      kind && kinds[kind],
      chip && t("settings-passwords-ssh-in-chip"),
      t("settings-passwords-ssh-added", { when: timestamp(added) }),
    ];
    const remove = () =>
      confirm({
        title: t("settings-passwords-ssh-remove-title", { name }),
        detail: t(chip ? "settings-passwords-ssh-remove-chip" : "settings-passwords-ssh-remove-description"),
        confirm: t("settings-protection-remove"),
        onConfirm: async () => {
          await removeSshKey(fingerprint);
          close();
        },
      });
    return (
      <Dialog
        title={name}
        size="large"
        onClose={close}
        actions={
          <>
            <Button destructive label={t("settings-protection-remove")} onClick={remove} />
            {!loaded && (
              <Action
                label={t("settings-passwords-ssh-load")}
                onClick={async () => {
                  await loadSshKey(fingerprint);
                  close();
                }}
              />
            )}
            <Action
              primary
              label={t("settings-passwords-ssh-copy-public")}
              onClick={async () => {
                copyText(await readSshPublicKey(fingerprint));
                close();
              }}
            />
          </>
        }
      >
        <view class="flex-col gap-1">
          <view class="text-body font-medium">{fingerprint}</view>
          <view class="text-body text-muted">{detail.filter(Boolean).join(" · ")}</view>
        </view>
        {() => {
          const current = keyring()?.ssh?.keys.find((entry) => entry.fingerprint === fingerprint);
          return (
            current && (
              <Group>
                <SystemSwitch
                  label={t("settings-passwords-ssh-confirm")}
                  checked={current.confirm}
                  change={(ask) => confirmSshKey(fingerprint, ask)}
                />
              </Group>
            )
          );
        }}
      </Dialog>
    );
  });

export function SshKeys({ ssh }: { ssh: NonNullable<Keyring["ssh"]> }) {
  const keys = [...ssh.keys].sort((a, b) => b.added - a.added);
  const socket = ssh.socket && "export SSH_AUTH_SOCK=" + ssh.socket;
  return (
    <Section
      title={t("settings-passwords-ssh")}
      action={
        <Button icon="plus" label={t("settings-passwords-ssh-add-row")} onClick={() => createKey(ssh.chipKeys)} />
      }
    >
      {(keys.length > 0 || socket) && (
        <Group>
          {keys.map((key) => (
            <LinkRow
              label={key.name || t("settings-passwords-ssh-unnamed")}
              value={key.loaded ? key.kind && kinds[key.kind] : t("settings-passwords-ssh-put-away")}
              onClick={() => showKey(key)}
            />
          ))}
          {socket && (
            <Row icon="terminal" label={socket}>
              <IconButton icon="copy" label={t("ui-edit-copy")} onClick={() => copyText(socket)} />
            </Row>
          )}
        </Group>
      )}
    </Section>
  );
}
