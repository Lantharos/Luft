import { createMemo, createResource, createSignal, createTask, untrack } from "@lantharos/adler";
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
import { cancelKey, ways as waysOf, type Entry, type Unlocking, type Ways } from "../commands.ts";
import { path } from "../folder/entries.ts";
import { pluggedKey } from "./key.ts";
import { Beside, Sealed } from "./sealed.tsx";

type Way = "password" | "key" | "recovery";

interface UnlockProps {
  entries: Entry[];
  title: string;
  action: string;
  /** Gets what opens it. The dialog closes once that has worked, unless this gives false. */
  run: (unlocking: Unlocking) => Promise<false | void>;
}

const offered = (found: Ways) =>
  [
    (found.password || found.sharedPassword) && ("password" as const),
    found.keys.length > 0 && ("key" as const),
    found.recovery && ("recovery" as const),
  ].filter((way) => way !== false);

/** Asks for whatever opens something that’s encrypted. */
export const unlock = (props: UnlockProps) => openDialog((close) => <Unlock {...props} close={close} />);

function Unlock({ entries, title, action, run, close }: UnlockProps & { close: () => void }) {
  const ways = createResource(
    () => path(entries[0]!),
    async (path) => {
      const found = await waysOf(path);
      const [first] = offered(found);
      if (first) choose(first);
      if (found.sharedKey) void open({ kind: "mine" });
      return found;
    },
  );
  const job = createTask(async (unlocking: Unlocking) => {
    if ((await run(unlocking)) !== false) close();
  });
  /** How it was last tried, whose problem is the one to show. */
  const [tried, remember] = createSignal<Way | undefined>(undefined);
  const open = (unlocking: Unlocking) => {
    remember(way());
    return job.run(unlocking);
  };
  const problem = () => (tried() === way() ? job.error()?.message : undefined);
  const unopenable = () => {
    const found = ways();
    return found && !found.sharedKey && !offered(found).length ? t("rover-encrypted-not-yours") : ways.error()?.message;
  };
  const [way, choose] = createSignal<Way>("password");
  const [secret, write] = createSignal("");
  const key = pluggedKey(() => way() === "key" && !job.busy());
  const asksPin = createMemo(
    () => way() === "key" && !!key() && !key()!.verifiesByItself && !!ways()?.keys.some((known) => known.pin),
  );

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
    if (ready() && !job.busy()) void open(unlocking());
  };
  const leave = () => {
    if (job.busy()) {
      if (way() !== "key") return;
      void cancelKey();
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
              options={choices.map((way) => [way, t(`rover-unlock-${way}`)] as const)}
              value={way}
              onChange={(chosen) => {
                write("");
                remember(undefined);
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
            <Problem text={problem} />
          </>
        ) : (
          <Beside picture={<Sealed entries={entries} />}>
            {() => {
              const found = ways();
              if (!found || !untrack(() => offered(found).length)) return null;
              return field(t(`rover-unlock-${way()}`));
            }}
            <Problem text={() => problem() || unopenable()} />
          </Beside>
        )
      }
    </Dialog>
  );
}
