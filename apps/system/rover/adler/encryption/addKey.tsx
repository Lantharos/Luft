import { createSignal } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { Button, Dialog, Labelled, openDialog, PasswordField, Problem, SecurityKeyTile, t } from "@lantharos/kontur";
import { task } from "../connections/state.tsx";
import { cancelKey, pluggedKey, type SecurityKey } from "./types.ts";

const SHORTEST_PIN = 4;
const SECOND_TOUCH = 2;

/** Adds a security key to those already chosen. */
export const addKey = (change: (add: (keys: SecurityKey[]) => SecurityKey[]) => void) =>
  openDialog((close) => (
    <AddKey
      close={close}
      added={(key) => {
        change((keys) => [...keys.filter((other) => other.credential !== key.credential), key]);
        close();
      }}
    />
  ));

function AddKey({ added, close }: { added: (key: SecurityKey) => void; close: () => void }) {
  const job = task("vault");
  const key = pluggedKey(() => true);
  const step = feed<number>("rover.touch");
  const [pin, write] = createSignal("");
  const [again, repeat] = createSignal("");
  const choosing = () => !!key() && !key()!.hasPin && !key()!.verifiesByItself;
  const asks = () => choosing() || !!key()?.hasPin;
  const ready = () => !!key() && (!asks() || (pin().length >= SHORTEST_PIN && (!choosing() || again() === pin())));
  const submit = () => {
    if (ready() && !job.busy()) job.run<SecurityKey>({ action: "enroll", pin: asks() ? pin() : null }, added);
  };
  const leave = () => {
    if (job.busy()) cancelKey();
    close();
  };
  const words = () => {
    if (job.busy()) return t(step() === SECOND_TOUCH ? "rover-key-touch-again" : "rover-key-touch");
    return key() ? key()!.name || t("rover-key-unnamed") : t("rover-key-plug-in");
  };
  const field = (label: string, value: () => string, change: (value: string) => void, first: boolean) => (
    <PasswordField label={label} placeholder="" value={value} onChange={change} onSubmit={submit} autoFocus={first} />
  );
  return (
    <Dialog
      title={t("rover-key-add-title")}
      onClose={leave}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} onClick={leave} />
          <Button primary label={t("rover-key-add")} disabled={() => !ready()} busy={job.busy} onClick={submit} />
        </>
      }
    >
      <SecurityKeyTile state={() => (job.busy() ? "touch" : key() ? "in" : "out")}>{words}</SecurityKeyTile>
      {() =>
        asks() && (
          <Labelled label={t(choosing() ? "rover-key-choose-pin" : "rover-key-pin")}>
            {field(t("rover-key-pin"), pin, write, true)}
          </Labelled>
        )
      }
      {() =>
        choosing() && (
          <Labelled
            label={t("rover-key-confirm-pin")}
            problem={() => again().length >= pin().length && again() !== pin() && t("rover-key-pin-mismatch")}
          >
            {field(t("rover-key-confirm-pin"), again, repeat, false)}
          </Labelled>
        )
      }
      <Problem text={job.error} />
    </Dialog>
  );
}
