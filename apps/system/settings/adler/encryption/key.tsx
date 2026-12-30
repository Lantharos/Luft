import { copyText, createSignal } from "@lantharos/adler";
import { Button, closeDialogs, Dialog, Labelled, PasswordField, t } from "@luft/kontur";
import { field } from "../shared/form";
import { step, task } from "../system/action";

const WORDS = 12;
const COLUMNS = 3;
/** Words can be told apart by their first letters. */
const ENOUGH = 4;

interface KeySheet {
  key: string;
  description: string;
  title: string;
  next?: () => void;
  /** Has to be kept before the dialog can close. */
  required?: boolean;
  /** Asks for a few of the words before going on. */
  verify?: boolean;
  copyable?: boolean;
}

function checkWritten(sheet: KeySheet) {
  const words = sheet.key.split(" ");
  const places = [0, 4, 8].map((start) => start + Math.floor(Math.random() * 4));
  step(() => {
    const answers = places.map((place) => {
      const [get, set] = createSignal("");
      const word = words[place]!;
      const typed = () => get().trim().toLowerCase();
      const right = () => typed() === word || (typed().length >= ENOUGH && word.startsWith(typed()));
      const wrong = () => typed().length >= ENOUGH && !right();
      return { number: place + 1, get, set, right, wrong };
    });
    const back = () => showKey(sheet);
    const ready = () => answers.every(({ right }) => right());
    const next = () => {
      if (ready()) (sheet.next ?? closeDialogs)();
    };
    const [first, second, third] = places.map((place) => place + 1);
    return (
      <Dialog
        title={t("ui-recovery-key-check-title")}
        onClose={back}
        actions={
          <>
            <Button label={t("settings-key-back")} onClick={back} />
            <Button primary disabled={() => !ready()} label={t("settings-protection-continue")} onClick={next} />
          </>
        }
      >
        <view class="text-body text-muted">
          {t("ui-recovery-key-check", { first: first!, second: second!, third: third! })}
        </view>
        {answers.map(({ number, get, set, wrong }, i) => (
          <Labelled
            label={t("ui-recovery-key-word", { number })}
            problem={() => wrong() && t("ui-recovery-key-word-wrong", { number })}
          >
            <PasswordField
              autoFocus={i === 0}
              label={t("ui-recovery-key-word", { number })}
              placeholder=""
              value={get}
              onChange={set}
              onSubmit={next}
            />
          </Labelled>
        ))}
      </Dialog>
    );
  });
}

function Words({ words }: { words: string[] }) {
  return (
    <view class="flex-col gap-2 bg-raised rounded-group p-4">
      {Array.from({ length: WORDS / COLUMNS }, (_, row) => (
        <view class="gap-2">
          {words.slice(row * COLUMNS, (row + 1) * COLUMNS).map((word, i) => (
            <view class="grow w-0 items-center gap-2">
              <view class="text-body text-muted tabular-nums">{row * COLUMNS + i + 1}</view>
              <view class="text-label font-semibold">{word}</view>
            </view>
          ))}
        </view>
      ))}
    </view>
  );
}

const done = { save: "saved", print: "printing" };

export function showKey(sheet: KeySheet) {
  step(() => {
    const job = task();
    const [kept, keep] = createSignal("");
    const [copied, copy] = createSignal(false);
    const [running, start] = createSignal("");
    const words = sheet.key.split(" ");
    const whole = words.length === WORDS;
    const save = (action: string) => {
      start(action);
      job.run<boolean>({ action, key: sheet.key }, (ok) => {
        if (!ok) return;
        if (sheet.verify) checkWritten(sheet);
        else keep(action);
      });
    };
    const ready = () => !!kept() || !(sheet.required || sheet.next);
    const finish = () => {
      if (job.busy()) return;
      if (sheet.required && !ready()) job.fail(t("settings-finish-key"));
      else closeDialogs();
    };
    return (
      <Dialog
        size="medium"
        title={sheet.title}
        onClose={finish}
        actions={
          <>
            {whole && (
              <Button label={t("ui-recovery-key-written")} disabled={job.busy} onClick={() => checkWritten(sheet)} />
            )}
            <Button
              label={t(sheet.next ? "settings-protection-continue" : "settings-about-done")}
              disabled={() => !ready() || job.busy()}
              primary
              onClick={sheet.next ?? closeDialogs}
            />
          </>
        }
      >
        <view class="text-body text-muted">{sheet.description}</view>
        {whole ? (
          <Words words={words} />
        ) : (
          <view class="bg-raised rounded-group p-4 text-label font-semibold">{sheet.key}</view>
        )}
        <view class="gap-2 flex-wrap">
          {(["save", "print"] as const).map((action) => () => (
            <Button
              label={t("ui-recovery-key-" + (kept() === action ? done[action] : action))}
              disabled={() => job.busy() && running() !== action}
              busy={() => job.busy() && running() === action}
              onClick={() => save(action)}
            />
          ))}
          {sheet.copyable !== false &&
            (() => (
              <Button
                disabled={job.busy}
                label={t(copied() ? "ui-recovery-key-copied" : "ui-recovery-key-copy")}
                onClick={() => {
                  copyText(sheet.key);
                  copy(true);
                }}
              />
            ))}
        </view>
        {job.problem}
      </Dialog>
    );
  });
}

type Outcome<T> = { done: T } | { wrongKey: string };

interface Unlocking {
  title: string;
  detail: string;
  action: string;
}

/** Changes how the disk unlocks, asking for its key when the change needs one. */
export function unlock(
  { title, detail, action }: Unlocking,
  params: object,
  done: (key: string | null) => void = closeDialogs,
) {
  step(() => {
    const secret = field("settings-encryption-unlock-disk-field", "", { secret: true });
    const [needsKey, ask] = createSignal(false);
    const job = task();
    const ready = () => !needsKey() || !!secret.raw();
    const submit = () => {
      if (!ready()) return;
      job.run<Outcome<string | null>>({ ...params, unlock: secret.raw() }, (result) => {
        if ("done" in result) return done(result.done);
        if (needsKey()) job.fail(result.wrongKey);
        ask(true);
        secret.set("");
      });
    };
    return (
      <Dialog
        title={t(title)}
        onClose={job.finish}
        actions={
          <>
            <Button label={t("ui-dialog-cancel")} disabled={job.busy} onClick={job.finish} />
            <Button primary label={t(action)} busy={job.busy} disabled={() => !ready()} onClick={submit} />
          </>
        }
      >
        <view class="text-body text-muted">{t(detail)}</view>
        {() =>
          needsKey() && (
            <>
              <view class="text-body">{t("settings-encryption-unlock-disk-description")}</view>
              {secret.render(submit, true)}
            </>
          )
        }
        {job.problem}
      </Dialog>
    );
  });
}

function keyWorks(older: boolean) {
  step(() => (
    <Dialog
      title={t("settings-recovery-check-title")}
      onClose={closeDialogs}
      actions={<Button primary label={t("settings-about-done")} onClick={closeDialogs} />}
    >
      <view class="text-body text-muted">
        {t(older ? "settings-recovery-check-works-older" : "settings-recovery-check-works")}
      </view>
    </Dialog>
  ));
}

export function checkKey(stored: boolean, older: boolean) {
  step(() => {
    const written = field("settings-recovery-check-field", "", { secret: true });
    const job = task();
    const ready = () => stored || !!written.get();
    const submit = () => {
      const key = written.get();
      if (!ready()) return;
      job.run<Outcome<boolean>>({ action: "check", key }, (result) => {
        if ("wrongKey" in result || !result.done) job.fail(t("settings-recovery-check-fails"));
        else keyWorks(key ? key.split(/\s+/).length !== WORDS : older);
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
            disabled={() => !ready()}
            busy={job.busy}
            onClick={submit}
          />
        }
      >
        <view class="text-body text-muted">
          {t(stored ? "settings-recovery-check-description-stored" : "settings-recovery-check-description")}
        </view>
        {written.render(submit, true)}
        {job.problem}
      </Dialog>
    );
  });
}
