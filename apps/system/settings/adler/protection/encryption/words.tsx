import { createSignal } from "@lantharos/adler";
import { Labelled, PasswordField, t } from "@lantharos/kontur";

export const WORDS = 12;
const COLUMNS = 3;
/** Words can be told apart by their first letters. */
const ENOUGH = 4;

/** The words of a recovery key, in order. */
export function RecoveryWords({ words }: { words: string[] }) {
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

/** Asks for a few of the words, to see that they were kept. */
export function createWordCheck(words: string[]) {
  const places = [0, 4, 8].map((start) => start + Math.floor(Math.random() * 4));
  const answers = places.map((place) => {
    const [get, set] = createSignal("");
    const word = words[place]!;
    const typed = () => get().trim().toLowerCase();
    const right = () => typed() === word || (typed().length >= ENOUGH && word.startsWith(typed()));
    const wrong = () => typed().length >= ENOUGH && !right();
    return { number: place + 1, get, set, right, wrong };
  });
  const [first, second, third] = places.map((place) => place + 1);
  return {
    ready: () => answers.every(({ right }) => right()),
    fields: (onSubmit: () => void) => (
      <>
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
              onSubmit={onSubmit}
            />
          </Labelled>
        ))}
      </>
    ),
  };
}
