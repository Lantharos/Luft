import { createSignal } from "@lantharos/adler";
import { Labelled, openDialog, PasswordField, t } from "@lantharos/kontur";
import type { Outcome } from "../../commands.ts";
import { createJob, during } from "../../state/work.ts";
import { Form } from "./form.tsx";

interface KeyRequest<T> {
  /** What’s busy while it runs, such as a partition. */
  about: string;
  title: string;
  detail?: string;
  action: string;
  /** Asks for somebody’s own password, instead of a drive’s passphrase. */
  own?: boolean;
  /** Gives null when somebody declined. */
  work: (unlock: string) => Promise<Outcome<T> | null>;
  done?: (value: T) => void;
}

function KeyDialog<T>({ close, ...request }: KeyRequest<T> & { close: () => void }) {
  const { about, title, detail, action, own, work, done } = request;
  const [key, write] = createSignal("");
  const job = createJob(about, async () => {
    const outcome = await work(key());
    if (!outcome) return;
    if ("wrongKey" in outcome)
      throw new Error(t(own ? "disks-encryption-wrong-own-key" : "disks-encryption-wrong-key"));
    close();
    done?.(outcome.done);
  });
  const label = t(own ? "disks-encryption-own-key-prompt" : "disks-encryption-key-prompt");
  const submit = () => {
    if (key()) job.run();
  };
  return (
    <Form told {...{ title, action, job, submit, close }} ready={() => !!key()}>
      {detail && <view class="text-body text-muted">{detail}</view>}
      <Labelled label={label} problem={job.problem}>
        <PasswordField autoFocus label={label} placeholder="" value={key} onChange={write} onSubmit={submit} />
      </Labelled>
    </Form>
  );
}

export const askKey = <T,>(request: KeyRequest<T>) =>
  openDialog((close) => <KeyDialog {...request} close={close} />);

/** Does something with the key Luft keeps, and asks for one when it has none. Gives false when somebody declined. */
export async function withKey<T>(request: KeyRequest<T>) {
  const outcome = await during(request.about, () => request.work(""));
  if (!outcome) return false;
  if ("wrongKey" in outcome) askKey(request);
  else request.done?.(outcome.done);
  return true;
}
