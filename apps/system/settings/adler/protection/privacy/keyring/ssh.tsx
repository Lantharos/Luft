import { copyText, createSignal } from "@lantharos/adler";
import { Button, Dialog, Group, IconButton, LinkRow, openDialog, Row, Section, Segmented, SwitchRow, t } from "@lantharos/kontur";
import { SystemSwitch } from "../../../shared/controls";
import { Action, confirm } from "../../../shared/dialogs";
import { field } from "../../../shared/form";
import { timestamp } from "../../../shared/time";
import type { Keyring, SshKey } from "../types";
import { keyring, text } from "./state";

const kinds = { ed25519: "Ed25519", "mldsa44-ed25519": "ML-DSA-44 + Ed25519", ecdsa: "ECDSA" };
const made = ["ed25519", "mldsa44-ed25519"] as const;

const createKey = (hasChip: boolean) =>
  openDialog((close) => {
    const name = field("settings-passwords-ssh-name");
    const [chip, keepInChip] = createSignal(hasChip);
    const [kind, pick] = createSignal<(typeof made)[number]>("ed25519");
    return (
      <Dialog
        title={text("ssh-add-title")}
        onClose={close}
        size="medium"
        actions={
          <Action
            primary
            label={text("ssh-add")}
            op="generate"
            disabled={() => !name.get()}
            data={() => ({ name: name.get(), kind: chip() ? "chip" : kind() })}
            done={close}
          />
        }
      >
        <view class="text-body text-muted">{text("ssh-add-description")}</view>
        {name.render(undefined, true)}
        {hasChip && (
          <Group>
            <SwitchRow
              label={text("ssh-chip")}
              detail={text("ssh-chip-description")}
              checked={chip}
              onChange={keepInChip}
            />
          </Group>
        )}
        {() =>
          !chip() && (
            <view class="flex-col gap-2.5">
              <Segmented
                label={text("ssh-type")}
                value={kind}
                options={made.map((id) => [id, kinds[id]] as const)}
                onChange={pick}
              />
              {() =>
                kind() === "mldsa44-ed25519" && (
                  <view class="text-caption text-muted">{text("ssh-type-hybrid")}</view>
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
    const name = key.name || text("ssh-unnamed");
    const detail = [kind && kinds[kind], chip && text("ssh-in-chip"), text("ssh-added", { when: timestamp(added) })];
    const remove = () =>
      confirm({
        title: text("ssh-remove-title", { name }),
        detail: text(chip ? "ssh-remove-chip" : "ssh-remove-description"),
        confirm: t("settings-protection-remove"),
        op: "remove",
        data: fingerprint,
        done: close,
      });
    return (
      <Dialog
        title={name}
        size="large"
        onClose={close}
        actions={
          <>
            <Button destructive label={t("settings-protection-remove")} onClick={remove} />
            {!loaded && <Action label={text("ssh-load")} op="load" data={() => fingerprint} done={close} />}
            <Action<string>
              label={text("ssh-copy-public")}
              op="publicKey"
              data={() => fingerprint}
              done={(value) => {
                copyText(value);
                close();
              }}
              primary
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
                  label={text("ssh-confirm")}
                  checked={current.confirm}
                  op="confirm"
                  data={(confirm) => ({ fingerprint, confirm })}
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
      title={text("ssh")}
      action={<Button icon="plus" label={text("ssh-add-row")} onClick={() => createKey(ssh.chipKeys)} />}
    >
      {(keys.length > 0 || socket) && (
        <Group>
          {keys.map((key) => (
            <LinkRow
              label={key.name || text("ssh-unnamed")}
              value={key.loaded ? key.kind && kinds[key.kind] : text("ssh-put-away")}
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
