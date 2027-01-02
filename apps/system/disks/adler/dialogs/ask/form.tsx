import { createEffect, untrack, type Accessor, type Child } from "@lantharos/adler";
import { Button, Dialog, t } from "@lantharos/kontur";
import type { Job } from "../../state/work.ts";

interface FormProps {
  title: string | Accessor<string>;
  size?: "small" | "medium" | "large";
  action: string;
  destructive?: boolean;
  job: Job;
  /** Whether everything it needs is filled in. */
  ready?: Accessor<boolean>;
  /** Whether what it’s about still exists. */
  exists?: Accessor<boolean>;
  /** Whether it stopped partway, with nothing left to do but close it. */
  over?: Accessor<boolean>;
  /** Whether a field says what went wrong already. */
  told?: boolean;
  /** What has to be filled in last, next to the actions. */
  last?: Child;
  /** Stops what’s being done, while it can be. */
  stop?: Accessor<(() => void) | null>;
  /** Something else to do instead. */
  aside?: Child;
  submit: () => void;
  close: () => void;
  children?: Child;
}

/** Does one thing, and stays open until that’s done. */
export function Form(props: FormProps) {
  const { title, size, action, destructive, job, ready = () => true, exists = () => true, over, told, last, stop, aside } = props;
  const { working, problem } = job;
  const leave = () => !working() && props.close();
  createEffect(() => {
    if (!exists() && !working()) untrack(props.close);
  });
  return (
    <Dialog
      title={title}
      size={size}
      onClose={leave}
      pinned={
        <>
          {last}
          {!told && <Problem text={problem} />}
        </>
      }
      actions={() =>
        over?.() ? (
          <Button primary label={t("disks-close")} onClick={props.close} />
        ) : (
          <>
            {aside}
            {working() && stop?.() ? (
              <Button label={t("disks-stop")} onClick={stop()!} />
            ) : (
              <Button label={t("disks-cancel")} disabled={working} onClick={leave} />
            )}
            <Button
              primary
              destructive={destructive}
              label={action}
              busy={working}
              disabled={() => !ready()}
              onClick={() => ready() && props.submit()}
            />
          </>
        )
      }
    >
      {props.children}
    </Dialog>
  );
}

/** Why something in a dialog didn’t work. */
export function Problem({ text }: { text: Accessor<string> }) {
  return () => text() && <view class="text-body text-danger">{text()}</view>;
}
