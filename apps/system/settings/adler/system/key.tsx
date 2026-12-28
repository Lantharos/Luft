import { copyText, createSignal } from "@lantharos/adler";
import { Button, Dialog, TextField, t } from "@luft/porcelain";
import { close, openDialog, task } from "./action";

interface KeySheet {
  key: string;
  description: string;
  title: string;
  next?: () => void;
  required?: boolean;
  verify?: boolean;
  copyable?: boolean;
}
function checkWritten(sheet: KeySheet) {
  const words = sheet.key.split(" ");
  const indexes = [0, 4, 8].map((start) => start + Math.floor(Math.random() * 4));
  openDialog(() => {
    const fields = indexes.map(() => createSignal(""));
    const match = (i: number) => {
      const value = fields[i]![0]().trim().toLowerCase();
      const word = words[indexes[i]!]!;
      return value === word || (value.length >= 4 && word.startsWith(value));
    };
    const back = () => showKey(sheet);
    const ready = () => fields.every((_, i) => match(i));
    const next = () => {
      if (ready()) (sheet.next ?? close)();
    };
    return (
      <Dialog
        title={t("ui-recovery-key-check-title")}
        onClose={back}
        actions={
          <>
            <Button label={t("settings-adler-key-back")} onClick={back} />
            <Button primary disabled={() => !ready()} label={t("settings-protection-continue")} onClick={next} />
          </>
        }
      >
        <view class="text-sm text-muted">
          {t("ui-recovery-key-check", { first: indexes[0]! + 1, second: indexes[1]! + 1, third: indexes[2]! + 1 })}
        </view>
        {fields.map(([get, set], i) => {
          const number = indexes[i]! + 1;
          const label = t("ui-recovery-key-word", { number });
          return (
            <view class="flex-col gap-1">
              <TextField
                secret
                autoFocus={i === 0}
                value={get}
                onChange={set}
                label={label}
                placeholder={label}
                onSubmit={next}
              />
              {() =>
                get().length >= 4 &&
                !match(i) && <view class="text-sm text-muted">{t("ui-recovery-key-word-wrong", { number })}</view>
              }
            </view>
          );
        })}
      </Dialog>
    );
  });
}

export function showKey(sheet: KeySheet) {
  openDialog(() => {
    const job = task();
    const [kept, mark] = createSignal("");
    const [copied, setCopied] = createSignal(false);
    const [running, setRun] = createSignal("");
    const words = sheet.key.split(" ");
    const save = (action: string) => {
      setRun(action);
      job.run<boolean>({ action, key: sheet.key }, (ok) => {
        if (ok) {
          if (sheet.verify) checkWritten(sheet);
          else mark(action);
        }
      });
    };
    const ready = () => !!kept() || !(sheet.required || sheet.next);
    const finish = () => {
      if (job.busy()) return;
      if (sheet.required && !ready()) job.fail(t("settings-adler-finish-key"));
      else close();
    };
    return (
      <Dialog
        width={510}
        title={sheet.title}
        onClose={finish}
        actions={
          <>
            {words.length === 12 && (
              <Button label={t("ui-recovery-key-written")} disabled={job.busy} onClick={() => checkWritten(sheet)} />
            )}
            <Button
              label={t(sheet.next ? "settings-protection-continue" : "settings-about-done")}
              disabled={() => !ready() || job.busy()}
              primary
              onClick={sheet.next ?? close}
            />
          </>
        }
      >
        <view class="text-sm text-muted">{sheet.description}</view>
        <view class="flex-col gap-2 bg-recess rounded-[12px] p-4">
          {words.length === 12 ? (
            [0, 3, 6, 9].map((n) => (
              <view class="gap-2">
                {words.slice(n, n + 3).map((word, i) => (
                  <view class="grow w-0 items-center gap-2">
                    <view class="text-sm text-muted">{n + i + 1}</view>
                    <view class="font-semibold">{word}</view>
                  </view>
                ))}
              </view>
            ))
          ) : (
            <view class="font-semibold">{sheet.key}</view>
          )}
        </view>
        <view class="gap-2">
          {(["save", "print"] as const).map((action) => () => (
            <Button
              label={t("ui-recovery-key-" + (kept() === action ? (action === "save" ? "saved" : "printing") : action))}
              disabled={job.busy}
              busy={() => job.busy() && running() === action}
              onClick={() => save(action)}
            />
          ))}
          {() =>
            sheet.copyable !== false && (
              <Button
                disabled={job.busy}
                label={t(copied() ? "ui-recovery-key-copied" : "ui-recovery-key-copy")}
                onClick={() => {
                  copyText(sheet.key);
                  setCopied(true);
                }}
              />
            )
          }
        </view>
        {job.message}
      </Dialog>
    );
  });
}

type Outcome<T> = { done: T } | { wrongKey: string };

export function unlock(
  title: string,
  detail: string,
  label: string,
  params: object,
  done: (key: string | null) => void = close,
) {
  openDialog(() => {
    const [secret, setSecret] = createSignal("");
    const [needsKey, ask] = createSignal(false);
    const job = task();
    const submit = () => {
      if (needsKey() && !secret()) return;
      job.run<Outcome<string | null>>({ ...params, unlock: secret() }, (result) => {
        if ("done" in result) done(result.done);
        else {
          if (needsKey()) job.fail(result.wrongKey);
          ask(true);
          setSecret("");
        }
      });
    };
    return (
      <Dialog
        title={t(title)}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("settings-about-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button primary label={t(label)} busy={job.busy} disabled={() => needsKey() && !secret()} onClick={submit} />
          </>
        }
      >
        <view class="text-sm text-muted">{t(detail)}</view>
        {() =>
          needsKey() && (
            <>
              <view class="text-sm">{t("settings-encryption-unlock-disk-description")}</view>
              <TextField
                secret
                autoFocus
                label={t("settings-encryption-unlock-disk-field")}
                placeholder={t("settings-encryption-unlock-disk-field")}
                value={secret}
                onChange={setSecret}
                onSubmit={submit}
              />
            </>
          )
        }
        {job.message}
      </Dialog>
    );
  });
}

export function checkKey(stored: boolean, older: boolean) {
  openDialog(() => {
    const [value, set] = createSignal("");
    const job = task();
    const submit = () => {
      const key = value().trim();
      if (!stored && !key) return;
      job.run<Outcome<boolean>>({ action: "check", key }, (result) => {
        if ("wrongKey" in result || !result.done) job.fail(t("settings-recovery-check-fails"));
        else
          openDialog(() => (
            <Dialog
              title={t("settings-recovery-check-title")}
              onClose={close}
              actions={<Button primary label={t("settings-about-done")} onClick={close} />}
            >
              <view>
                {t(
                  (key ? key.split(/\s+/).length !== 12 : older)
                    ? "settings-recovery-check-works-older"
                    : "settings-recovery-check-works",
                )}
              </view>
            </Dialog>
          ));
      });
    };
    return (
      <Dialog
        title={t("settings-recovery-check-title")}
        onClose={job.finish}
        actions={
          <Button
            primary
            label={t("settings-recovery-check")}
            disabled={() => !stored && !value().trim()}
            busy={job.busy}
            onClick={submit}
          />
        }
      >
        <view class="text-sm text-muted">
          {t(stored ? "settings-recovery-check-description-stored" : "settings-recovery-check-description")}
        </view>
        <TextField
          secret
          autoFocus
          value={value}
          onChange={set}
          label={t("settings-recovery-check-field")}
          placeholder={t("settings-recovery-check-field")}
          onSubmit={submit}
        />
        {job.message}
      </Dialog>
    );
  });
}
