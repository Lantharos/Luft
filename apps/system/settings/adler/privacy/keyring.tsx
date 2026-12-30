import { copyText, createEffect, createSignal, feed } from "@lantharos/adler";
import { Button, Dialog, Switch, t } from "@luft/porcelain";
import type { Access, Keyring, SshKey } from "../../src/lib/bindings";
import { Action, close, confirm, field, loading, run, scroll } from "../connections/common";
import { Group, heading, row, segment } from "../controls";
import { empty, computer, Feature, jump, setDialog } from "../sections/shared";
import { control, note, timestamp } from "./controls";

const status = feed<Keyring | null>("settings.keyring");
const text = (key: string, values?: Record<string, string | number>) => t("settings-passwords-" + key, values);
const kinds = { ed25519: "Ed25519", "mldsa44-ed25519": "ML-DSA-44 + Ed25519", ecdsa: "ECDSA" };
function createKey(hasChip: boolean) {
  const name = field("settings-passwords-ssh-name");
  const [chip, setChip] = createSignal(hasChip),
    [chosen, pick] = createSignal("ed25519");
  setDialog(() => () => (
    <Dialog
      title={text("ssh-add-title")}
      onClose={close}
      size="medium"
      actions={
        <Action
          primary
          label={text("ssh-add")}
          op="generate"
          disabled={() => !name.get().trim()}
          data={() => ({ name: name.get().trim(), kind: chip() ? "chip" : chosen() })}
          done={close}
        />
      }
    >
      {note(text("ssh-add-description"))}
      {name.render()}
      {hasChip && row(text("ssh-chip"), <Switch checked={chip} label={text("ssh-chip")} onChange={setChip} />)}
      {() =>
        chip() ? (
          note(text("ssh-chip-description"))
        ) : (
          <>
            {segment(
              "settings-passwords-ssh-type",
              chosen,
              [
                ["ed25519", kinds.ed25519],
                ["mldsa44-ed25519", kinds["mldsa44-ed25519"]],
              ],
              (value) => pick(String(value)),
            )}
            {() => chosen() === "mldsa44-ed25519" && note(text("ssh-type-hybrid"))}
          </>
        )
      }
    </Dialog>
  ));
}

function showKey(key: SshKey) {
  const { fingerprint, loaded, chip, kind, added } = key;
  const name = key.name || text("ssh-unnamed");
  const detail = [kind && kinds[kind], chip && text("ssh-in-chip"), text("ssh-added", { when: timestamp(added) })]
    .filter(Boolean)
    .join(" · ");
  const remove = () =>
    confirm(
      text("ssh-remove-title", { name }),
      text(chip ? "ssh-remove-chip" : "ssh-remove-description"),
      t("settings-protection-remove"),
      "remove",
      fingerprint,
    );
  setDialog(() => () => (
    <Dialog
      title={name}
      size="large"
      onClose={close}
      actions={
        <>
          <Button label={t("settings-protection-remove")} onClick={remove} />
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
      {note(detail)}
      <view class="text-sm font-medium">{fingerprint}</view>
      {() => {
        const current = status()?.ssh?.keys.find((entry) => entry.fingerprint === fingerprint);
        return (
          current && control(text("ssh-confirm"), current.confirm, "confirm", (confirm) => ({ fingerprint, confirm }))
        );
      }}
    </Dialog>
  ));
}

function access(data: Access) {
  const forget = (app: string, key: string) =>
    confirm(text("forget-title", { app }), text("forget-description", { app }), text("forget"), "forget", key);
  const clear = () =>
    confirm(
      text("history-clear-title"),
      text("history-clear-confirm"),
      text("history-clear-button"),
      "clear",
      undefined,
    );
  setDialog(() => () => (
    <Dialog
      title={text("apps")}
      size="large"
      onClose={close}
      actions={data.history.length > 0 && <Button label={text("history-clear")} onClick={clear} />}
    >
      {scroll(
        <>
          {heading("settings-passwords-stores")}
          {data.stores.map(({ name, key, secrets }) => (
            <view class="gap-3 items-center">
              <view class="grow min-w-0 flex-col gap-1">
                <view class="truncate font-medium">{name}</view>
                {note(text("stores-count", { count: secrets }))}
              </view>
              <Button label={text("forget")} onClick={() => forget(name, key)} />
            </view>
          ))}
          {heading("settings-passwords-history")}
          {data.history.map(({ time, app, action, what }) => (
            <view class="flex-col gap-1">
              <view class="truncate font-medium">
                {text("history-" + action + (what ? "" : "-unnamed"), { app, item: what })}
              </view>
              {note(timestamp(time))}
            </view>
          ))}
        </>,
      )}
    </Dialog>
  ));
}

export function KeyringPage() {
  createEffect(() => {
    if (status()?.locked) close();
  });
  return () => {
    const current = status();
    if (computer().preview) return empty("key-round", "settings-unavailable");
    if (current === undefined) return loading();
    if (!current) return note(text("not-running"));
    const { locked, chip, tpmSealed, itemCount, lockWithScreen, fingerprintUnlock, pin, ssh } = current;
    const sealed = chip === "ready" && tpmSealed;
    return (
      <>
        <Feature
          icon={locked ? "lock" : "lock-open"}
          title={locked ? text("locked") : text("contents", { count: itemCount })}
          description={text(sealed ? "protected-chip" : "protected")}
        >
          <Action primary={locked} op={locked ? "unlock" : "lock"} label={text(locked ? "unlock" : "lock")} />
        </Feature>
        {!locked && (
          <>
            <Group>
              {chip === "ready" && !sealed && row(text("seal-title"), <Action label={text("seal")} op="reseal" />)}
              {fingerprintUnlock && note(text("fingerprint-on"))}
              {control(text("lock-with-screen"), lockWithScreen, "screen")}
              {sealed && (fingerprintUnlock || pin) && control(text("pin"), pin, "setPin")}
              {jump(text("apps"), () =>
                run<Access | null>("access", undefined, (data) => {
                  if (data && status()?.locked === false) access(data);
                }),
              )}
            </Group>
            {ssh && (
              <>
                {heading(
                  "settings-passwords-ssh",
                  <Button label={text("ssh-add-row")} onClick={() => createKey(ssh.chipKeys)} />,
                )}
                {(ssh.keys.length > 0 || ssh.socket) && (
                  <Group>
                    {[...ssh.keys]
                      .sort((a, b) => b.added - a.added)
                      .map((key) =>
                        jump(
                          key.name || text("ssh-unnamed"),
                          () => showKey(key),
                          key.loaded ? key.kind && kinds[key.kind] : text("ssh-put-away"),
                        ),
                      )}
                    {ssh.socket && (
                      <view class="gap-3 items-center py-2">
                        <view class="grow min-w-0 rounded-[10px] bg-recess px-3 h-9 items-center">
                          <view class="text-sm truncate-middle">{"export SSH_AUTH_SOCK=" + ssh.socket}</view>
                        </view>
                        <Button
                          label={t("ui-edit-copy")}
                          onClick={() => copyText("export SSH_AUTH_SOCK=" + ssh.socket)}
                        />
                      </view>
                    )}
                  </Group>
                )}
              </>
            )}
          </>
        )}
      </>
    );
  };
}
