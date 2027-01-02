import { createSignal } from "@lantharos/adler";
import { Button, closeDialogs, Dialog, KeepKey, type Keeping, Labelled, PasswordField, t } from "@lantharos/kontur";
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
            <Button primary disabled={() => !ready()} label={t("ui-dialog-continue")} onClick={next} />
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

export function showKey(sheet: KeySheet) {
  step(() => {
    const job = task();
    const [kept, keep] = createSignal<Keeping | null>(null);
    const [running, start] = createSignal<Keeping | null>(null);
    const words = sheet.key.split(" ");
    const whole = words.length === WORDS;
    const save = (action: Keeping) => {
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
              label={t(sheet.next ? "ui-dialog-continue" : "settings-about-done")}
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
        <KeepKey
          secret={sheet.key}
          running={() => (job.busy() ? running() : null)}
          kept={kept}
          onKeep={save}
          copyable={sheet.copyable !== false}
        />
        {job.problem}
      </Dialog>
    );
  });
}
