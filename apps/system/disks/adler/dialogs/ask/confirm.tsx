import { openDialog } from "@lantharos/kontur";
import { createJob } from "../../state/work.ts";
import { Form } from "./form.tsx";
import { createTypedName } from "./typedName.tsx";

interface Question {
  about: string;
  title: string;
  detail: string;
  action: string;
  /** The name to type first, when it’s about a drive that’s built in. */
  typed?: string;
  /** Gives false when somebody declined after all. */
  work: () => Promise<unknown>;
}

function Confirm({ about, title, detail, action, typed, work, close }: Question & { close: () => void }) {
  const job = createJob(about, async () => {
    if ((await work()) !== false) close();
  });
  const submit = () => {
    if (name.matches()) job.run();
  };
  const name = createTypedName(typed, submit);
  return (
    <Form destructive {...{ title, action, job, submit, close }} ready={name.matches} last={name.field}>
      <view class="text-body text-muted">{detail}</view>
    </Form>
  );
}

/** Asks before something that can’t be undone, and stays open until it’s done. */
export const confirm = (question: Question) => openDialog((close) => <Confirm {...question} close={close} />);
