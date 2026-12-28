import { copyText, createSignal, post } from "@lantharos/adler";
import { Button, Dialog, NavItem, Scroll, TextField, t } from "@luft/porcelain";
import { Message, show, task } from "./state.tsx";

export interface SecurityKey {
  credential: string;
  name: string;
  pin: boolean;
}
interface Device {
  name: string;
  hasPin: boolean;
  verifiesByItself: boolean;
}
export interface Ways {
  password: boolean;
  sharedPassword: boolean;
  sharedKey: boolean;
  recovery: boolean;
  keys: SecurityKey[];
}

export function field(
  label: string,
  value: () => string,
  write: (v: string) => void,
  submit: () => void,
  focus = false,
  secret = true,
) {
  return (
    <view class="shrink-0">
      <TextField
        label={t(label)}
        placeholder={t(label)}
        secret={secret}
        value={value}
        onChange={write}
        autoFocus={focus}
        onSubmit={submit}
      />
    </view>
  );
}

export function Enroll({ added, cancel }: { added: (key: SecurityKey) => void; cancel: () => void }) {
  const job = task("vault");
  const [device, setDevice] = createSignal<Device | null>(null);
  const [pin, setPin] = createSignal("");
  const [again, repeat] = createSignal("");
  const find = () =>
    job.run<Device | null>({ action: "key" }, (key) => {
      setDevice(key);
      if (!key) job.fail(t("rover-vault-key-required"));
    });
  const choosing = () => !!device() && !device()!.hasPin && !device()!.verifiesByItself;
  const ask = () => choosing() || device()?.hasPin;
  const mismatch = () => choosing() && pin() !== again();
  const invalid = () => !!ask() && (pin().length < 4 || mismatch());
  function submit() {
    if (!device()) return find();
    if (!invalid()) job.run<SecurityKey>({ action: "enroll", pin: ask() ? pin() : null }, added);
  }
  function back() {
    if (job.busy()) post("rover.cancelKey", null);
    else cancel();
  }
  find();
  return (
    <Dialog
      title={t("rover-key-add-title")}
      onClose={back}
      actions={
        <>
          <Button label={t("rover-cancel")} onClick={back} />
          {() => (
            <Button
              primary
              label={t(device() ? "rover-key-add" : "rover-cloud-try-again")}
              disabled={invalid}
              busy={job.busy}
              onClick={submit}
            />
          )}
        </>
      }
    >
      {() => device() && <view class="text-sm text-muted">{device()!.name || t("rover-key-unnamed")}</view>}
      {() => ask() && field(choosing() ? "rover-key-choose-pin" : "rover-key-pin", pin, setPin, submit, true)}
      {() => choosing() && field("rover-key-confirm-pin", again, repeat, submit)}
      <Message
        text={() =>
          job.error() ||
          (device() && job.busy()
            ? t("rover-key-touch")
            : mismatch() && again().length >= pin().length
              ? t("rover-key-pin-mismatch")
              : "")
        }
      />
    </Dialog>
  );
}

export function recovery(key: string, opens: string[]) {
  show(() => {
    const job = task("vault");
    const [acknowledge, confirm] = createSignal(false);
    function save() {
      job.run<{ saved: boolean; besideWhatItOpens: boolean }>({ action: "save", key, opens }, (r) => {
        if (r.besideWhatItOpens) job.fail(t("rover-recovery-beside"));
        else if (r.saved) confirm(true);
      });
    }
    const finish = () => {
      if (acknowledge()) job.finish();
      else job.fail(t("rover-vault-confirm-recovery"));
    };
    return (
      <Dialog
        width={492}
        title={t("rover-recovery-title")}
        onClose={finish}
        actions={<Button primary label={t("rover-vault-recovery-safe")} disabled={job.busy} onClick={job.finish} />}
      >
        <view class="text-sm text-muted">{t("rover-recovery-description")}</view>
        <view class="flex-col rounded-xl bg-selected p-3">
          {key.match(/.{1,38}/g)?.map((part) => (
            <view class="text-sm font-medium">{part}</view>
          ))}
        </view>
        <view class="items-center gap-2">
          <Button disabled={job.busy} label={t("rover-vault-recovery-save")} onClick={save} />
          <Button
            disabled={job.busy}
            label={t("rover-vault-recovery-print")}
            onClick={() => job.run<boolean>({ action: "print", key }, (printed) => confirm(printed))}
          />
          <Button disabled={job.busy} label={t("rover-vault-recovery-copy")} onClick={() => copyText(key)} />
        </view>
        <Message text={job.error} />
      </Dialog>
    );
  });
}

export function options() {
  show(() => {
    const job = task("vault");
    const [idle, choose] = createSignal<number | undefined>(undefined);
    const [key, reveal] = createSignal("");
    const [copied, copiedKey] = createSignal(false);
    job.run<number>({ action: "idle" }, choose);
    const change = (minutes: number) => job.run<number>({ action: "idle", minutes }, choose);
    return (
      <Dialog title={t("rover-vault-actions")} onClose={job.finish}>
        <view class="flex-col">
          <view class="text-sm font-semibold px-2 pb-1">{t("rover-vault-idle")}</view>
          {[0, 5, 15, 30, 60].map((minutes) => (
            <NavItem
              quiet
              icon="clock"
              label={minutes ? t("rover-vault-idle-after", { minutes }) : t("rover-vault-idle-never")}
              selected={() => idle() === minutes}
              onClick={() => change(minutes)}
            />
          ))}
        </view>
        {() =>
          key() ? (
            <view class="flex-col gap-2">
              <view class="text-sm text-muted">{t("rover-my-key-description")}</view>
              <view class="flex-col bg-selected rounded-xl p-3 h-28">
                <Scroll>
                  {key()
                    .match(/.{1,37}/g)
                    ?.map((part) => (
                      <view class="text-sm shrink-0">{part}</view>
                    ))}
                </Scroll>
              </view>
              {() => (
                <Button
                  label={t(copied() ? "rover-my-key-copied" : "rover-my-key-copy")}
                  onClick={() => {
                    copyText(key());
                    copiedKey(true);
                  }}
                />
              )}
            </view>
          ) : (
            <Button
              label={t("rover-my-key-title")}
              busy={job.busy}
              onClick={() => job.run<string>({ action: "mine" }, reveal)}
            />
          )
        }
        <Message text={job.error} />
      </Dialog>
    );
  });
}
