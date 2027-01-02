import { createMemo, createSignal, createTask, untrack, type Accessor, type Child } from "@lantharos/adler";
import { Button, Dialog, Failure, Spinner, t } from "@lantharos/kontur";
import { restartApp } from "../commands.ts";

/** What can be set for an app. Each change answers with how things stand after it. */
export function createOptions<T>(load: () => Promise<T>) {
  const [value, know] = createSignal<T | undefined>(undefined);
  const work = createTask(async (ask: () => Promise<T | null>) => {
    const answer = await ask();
    if (answer) know(() => answer);
    return true;
  });
  /** Shows what’s expected until the answer is in, and what was there before if there is none. */
  const change = async (ask: () => Promise<T | null>, expected?: T) => {
    if (untrack(work.busy)) return;
    const before = untrack(value);
    if (expected) know(() => expected);
    if (!(await work.run(ask))) know(() => before);
  };
  const reload = () => change(load);
  void reload();
  return { value, busy: work.busy, error: work.error, change, reload };
}
export type Options<T> = ReturnType<typeof createOptions<T>>;

interface OptionsDialogProps<T> {
  title: string;
  size: "medium" | "large";
  options: Options<T>;
  close: () => void;
  /** Shows what can be set, and stays as that changes. */
  children: (value: Accessor<T>) => Child;
  /** Below everything else, such as a button. */
  end?: Child;
}

export function OptionsDialog<T>({ title, size, options, close, children, end }: OptionsDialogProps<T>) {
  const { value, busy, error, reload } = options;
  const loaded = createMemo(() => value() !== undefined);
  return (
    <Dialog title={title} size={size} onClose={close}>
      {() => {
        if (loaded()) return untrack(() => children(() => value()!));
        return busy() ? (
          <view class="justify-center py-8">
            <Spinner />
          </view>
        ) : (
          <Failure title={t("app-options-failed")} reason={error()?.message} onRetry={reload} />
        );
      }}
      {end}
      {() => loaded() && error() && <view class="text-danger text-body">{error()!.message}</view>}
    </Dialog>
  );
}

interface RestartProps<T> {
  app: string;
  name: string;
  options: Options<T>;
}

/** Offers to reopen an app that only notices a change when it starts. */
export function Restart<T extends { restart: boolean }>({ app, name, options }: RestartProps<T>) {
  const { value, change } = options;
  const restarting = createTask(() =>
    change(async () => {
      await restartApp(app);
      return { ...untrack(value)!, restart: false };
    }),
  );
  return () =>
    value()?.restart && (
      <view class="justify-end">
        <Button
          primary
          label={t("app-restart-named", { name })}
          busy={restarting.busy}
          onClick={() => void restarting.run()}
        />
      </view>
    );
}
