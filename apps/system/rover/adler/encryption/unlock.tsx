import { createMemo, createSignal, untrack } from "@lantharos/adler";
import {
  Button,
  Dialog,
  Labelled,
  openDialog,
  PasswordField,
  Problem,
  SecurityKeyTile,
  Segmented,
  t,
} from "@lantharos/kontur";
import { path, task } from "../connections/state.tsx";
import type { Browser, Entry } from "../model.ts";
import { Beside, Sealed } from "./sealed.tsx";
import { cancelKey, pluggedKey, type Unlocked, type Unlocking, type Ways } from "./types.ts";

type Way = "password" | "key" | "recovery";

interface UnlockProps {
  app: Browser;
  entries: Entry[];
  title: string;
  action: string;
  /** Gets what opens it, and closes the dialog once that has worked. */
  run: (close: () => void) => Unlocked;
}

/** Asks for whatever opens something that’s encrypted. */
export const unlock = (props: UnlockProps) => openDialog((close) => <Unlock {...props} close={close} />);

function Unlock({ app, entries, title, action, run, close }: UnlockProps & { close: () => void }) {
  const job = task("vault");
  const open = run(close);
  const [ways, learn] = createSignal<Ways | null>(null);
  const [way, choose] = createSignal<Way>("password");
  const [secret, write] = createSignal("");
  const key = pluggedKey(() => way() === "key" && !job.busy());
  const asksPin = createMemo(
    () => way() === "key" && !!key() && !key()!.verifiesByItself && !!ways()?.keys.some((known) => known.pin),
  );

  const offered = (found: Ways) =>
    [
      (found.password || found.sharedPassword) && ("password" as const),
      found.keys.length > 0 && ("key" as const),
      found.recovery && ("recovery" as const),
    ].filter((way) => way !== false);

  const looking = task("vault");
  looking.run<Ways>({ action: "ways", path: path(entries[0]!) }, (found) => {
    const [first] = offered(found);
    if (first) choose(first);
    learn(found);
    if (found.sharedKey) open({ kind: "mine" }, job);
    else if (!first) looking.fail(t("rover-encrypted-not-yours"));
  });

  const ready = () => {
    const found = ways();
    if (!found) return false;
    if (found.sharedKey) return true;
    if (way() === "key") return !!key() && (!asksPin() || !!secret());
    return offered(found).length > 0 && !!secret().trim();
  };
  const unlocking = (): Unlocking => {
    if (ways()!.sharedKey) return { kind: "mine" };
    if (way() === "key") return { kind: "key", pin: asksPin() ? secret() : null };
    return way() === "recovery" ? { kind: "recovery", key: secret().trim() } : { kind: "password", password: secret() };
  };
  const submit = () => {
    if (ready() && !job.busy()) open(unlocking(), job);
  };
  const leave = () => {
    if (job.busy()) {
      if (way() !== "key") return;
      cancelKey();
    }
    close();
  };
  const field = (label: string) => (
    <Labelled label={label}>
      <PasswordField label={label} placeholder="" value={secret} onChange={write} onSubmit={submit} autoFocus />
    </Labelled>
  );
  const touching = createMemo(() => way() === "key" && job.busy());
  const keyWords = () => {
    if (touching()) return t("rover-key-touch");
    return key() ? key()!.name || t("rover-key-unnamed") : t("rover-key-plug-in");
  };
  return (
    <Dialog
      size="medium"
      title={title}
      onClose={leave}
      actions={
        <>
          <Button label={t("ui-dialog-cancel")} disabled={() => job.busy() && !touching()} onClick={leave} />
          <Button primary label={action} disabled={() => !ready()} busy={job.busy} onClick={submit} />
        </>
      }
    >
      {() => {
        const found = ways();
        const choices = found && !found.sharedKey ? offered(found) : [];
        return (
          choices.length > 1 && (
            <Segmented
              label={t("rover-unlock-with")}
              options={choices.map((way) => [way, t("rover-unlock-" + way)] as const)}
              value={way}
              onChange={(chosen) => {
                write("");
                job.fail("");
                choose(chosen);
              }}
            />
          )
        );
      }}
      {() =>
        way() === "key" ? (
          <>
            <SecurityKeyTile state={() => (touching() ? "touch" : key() ? "in" : "out")}>{keyWords}</SecurityKeyTile>
            {() => asksPin() && field(t("rover-key-pin"))}
            <Problem text={job.error} />
          </>
        ) : (
          <Beside picture={<Sealed app={app} entries={entries} />}>
            {() => {
              const found = ways();
              if (!found || !untrack(() => offered(found).length)) return null;
              return field(t("rover-unlock-" + way()));
            }}
            <Problem text={() => job.error() || looking.error()} />
          </Beside>
        )
      }
    </Dialog>
  );
}
