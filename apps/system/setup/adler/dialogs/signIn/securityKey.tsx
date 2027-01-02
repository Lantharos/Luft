import { batch, createSignal, untrack } from "@lantharos/adler";
import { Button, Dialog, Labelled, openDialog, PasswordField, SecurityKeyTile, t } from "@lantharos/kontur";
import { addSecurityKey, waitForSecurityKey, type FoundSecurityKey } from "../../commands.ts";

const SHORTEST_PIN = 4;

/** How a key wants to be unlocked before it signs anyone in. */
function access({ hasPin, checksFingerprints }: FoundSecurityKey) {
  if (hasPin) return "enter-pin";
  return checksFingerprints ? "ready" : "choose-pin";
}

/** Waits for a security key, and adds it as a way to sign in. */
export const addKey = (done: () => void) =>
  openDialog((close) => {
    const [key, plug] = createSignal<FoundSecurityKey | null>(null);
    const [pin, setPin] = createSignal("");
    const [again, repeat] = createSignal("");
    const [touch, wait] = createSignal(0);
    const [busy, work] = createSignal(false);
    const [added, finish] = createSignal(false);
    const [problem, say] = createSignal("");

    const find = () => {
      plug(null);
      waitForSecurityKey().then(plug, (error: Error) => say(error.message));
    };
    find();

    const way = () => access(key()!);
    const ready = () => {
      if (!key()) return false;
      if (way() === "ready") return true;
      return pin().length >= SHORTEST_PIN && (way() === "enter-pin" || pin() === again());
    };
    const stop = (why: string) =>
      batch(() => {
        work(false);
        say(why);
        setPin("");
        repeat("");
      });
    const submit = () => {
      if (!untrack(ready) || untrack(busy)) return;
      batch(() => {
        work(true);
        say("");
        wait(0);
      });
      addSecurityKey(untrack(pin), wait).then(
        (change) => {
          if (change.outcome === "refused") {
            stop(t(`ui-sign-in-${change.refusal === "already-enrolled" ? "already-added" : change.refusal}`));
            if (change.refusal === "no-key") find();
            return;
          }
          stop("");
          finish(true);
          done();
        },
        (error: Error) => stop(error.message),
      );
    };
    const says = () => {
      if (added()) return t("ui-security-key-added");
      if (!key()) return t("ui-security-key-plug-in");
      if (!busy()) return t(`ui-security-key-${way()}`);
      return t((["ui-security-key-waiting", "ui-security-key-touch", "ui-security-key-touch-again"] as const)[touch()]!);
    };
    const field = (label: string, value: () => string, write: (text: string) => void, first: boolean) => (
      <PasswordField autoFocus={first} label={label} placeholder="" value={value} onChange={write} onSubmit={submit} />
    );
    return (
      <Dialog
        title={t("ui-security-key-add-title")}
        onClose={close}
        actions={() =>
          added() ? (
            <Button primary label={t("setup-done")} onClick={close} />
          ) : (
            <Button primary label={t("ui-sign-in-add")} busy={busy} disabled={() => !ready()} onClick={submit} />
          )
        }
      >
        <SecurityKeyTile state={() => (busy() && touch() ? "touch" : key() ? "in" : "out")}>{says}</SecurityKeyTile>
        {() =>
          key() &&
          !busy() &&
          !added() &&
          way() !== "ready" && (
            <>
              <Labelled label={t("ui-sign-in-pin")}>{field(t("ui-sign-in-pin"), pin, setPin, true)}</Labelled>
              {way() === "choose-pin" && (
                <Labelled
                  label={t("ui-security-key-pin-confirm")}
                  problem={() => again().length >= pin().length && again() !== pin() && t("ui-security-key-pin-mismatch")}
                >
                  {field(t("ui-security-key-pin-confirm"), again, repeat, false)}
                </Labelled>
              )}
            </>
          )
        }
        {() => problem() && <view class="text-body text-danger">{problem()}</view>}
      </Dialog>
    );
  });
