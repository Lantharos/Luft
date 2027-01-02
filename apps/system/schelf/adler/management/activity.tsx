import {
  createEffect,
  createMemo,
  createSignal,
  every,
  onCleanup,
  tone,
  untrack,
  motion,
  type Accessor,
  type Child,
} from "@lantharos/adler";
import { displaysOn, feed, post } from "@lantharos/adler/shell";
import { bytes, colors, Button, Dialog, Icon, IconButton, openDialog, Spinner, percent, t } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import type { Response } from "../store/data.ts";

interface Failure {
  crashed: boolean;
  missing?: { kind: string; name: string };
  package?: string;
  output: string[];
}
interface Operation {
  id: number;
  key: string;
  members: string[];
  title: string;
  error?: string;
  action: "install" | "remove" | "update";
  state: "queued" | "running" | "failed";
  progress?: { stage: string; fraction: number | null; transfer?: { done: number; total: number } | null } | null;
}
export const opened = feed<Response<Failure> & { name: string }>("schelf.opened");
const activity = feed<Operation[]>("schelf.activity");
export const accepted = feed<Response<number>>("schelf.accepted");
const operations = createMemo(() => {
  const index = new Map<string, Operation>();
  for (const op of activity() ?? []) {
    for (const key of [op.key, ...op.members]) {
      if (index.get(key)?.state !== "running") index.set(key, op);
    }
  }
  return index;
});

export function activityFor(keys: string[]) {
  return createMemo(() => {
    const index = operations();
    for (const key of keys) {
      const op = index.get(key);
      if (op) return op;
    }
  });
}

export const beingWorkedOn = (keys: string[]) => keys.some((key) => operations().has(key));

const [inline, updateInline] = createSignal(new Map<number, number>());

/** Says that a page shows this work, so the sidebar doesn’t have to. */
export function observe(id: number) {
  const [visible, setVisible] = createSignal(false);
  const change = (shown: boolean) => {
    if (shown === untrack(visible)) return;
    setVisible(shown);
    updateInline((counts) => {
      const next = new Map(counts);
      const count = (counts.get(id) ?? 0) + (shown ? 1 : -1);
      if (count) next.set(id, count);
      else next.delete(id);
      return next;
    });
  };
  change(true);
  onCleanup(() => change(false));
  return { visible, change };
}

function stage(op: Operation) {
  const step = op.progress?.stage;
  if (op.state === "queued" || step === "waiting") return "operation-waiting-" + op.action;
  if (step === "downloading" || step === "preparing") return "operation-" + step;
  return "operation-" + ({ install: "installing", remove: "removing", update: "updating" } as const)[op.action];
}

function fraction(op: Operation) {
  return op.state === "running" ? op.progress?.fraction : undefined;
}

/** How much of a download is here, such as 12 of 84 MB. */
export function transferred(op?: Operation) {
  const transfer = op?.state === "running" && op.progress?.transfer;
  return transfer && transfer.total
    ? t("operation-transferred", { done: bytes(transfer.done), total: bytes(transfer.total) })
    : "";
}

function inspect(op: Operation) {
  openDialog((close) => {
    const dismiss = () => {
      close();
      post("schelf.stop", op.id);
    };
    return (
      <Dialog
        title={op.title}
        onClose={dismiss}
        actions={<Button primary label={t("ui-toast-dismiss")} onClick={dismiss} />}
      >
        <view class="text-body text-muted">{op.error}</view>
      </Dialog>
    );
  });
}

export function Failed({ op }: { op: Operation }) {
  return <IconButton icon="dialog-warning" label={op.error || op.title} onClick={() => inspect(op)} />;
}

/** What’s being done about one app, for a page that shows it itself instead of leaving it to the sidebar. */
export function createActivity(current: Accessor<Operation | undefined>) {
  const id = createMemo(() => current()?.id);
  return {
    op: current,
    id,
    failed: createMemo(() => current()?.state === "failed"),
    stage: createMemo(() => {
      const op = current();
      return op ? stage(op) : "";
    }),
    fraction: createMemo(() => {
      const op = current();
      return op && fraction(op);
    }),
    cancel: () => post("schelf.stop", id()!),
  };
}

function InlineProgress({
  current,
  idle,
  compact,
}: {
  current: Accessor<Operation | undefined>;
  idle: () => Child;
  compact?: boolean;
}) {
  const { id, failed, stage: label, fraction: value, cancel } = createActivity(current);
  return () => {
    const job = id();
    if (job === undefined) return idle();
    const { visible, change } = observe(job);
    if (failed())
      return (
        <view onVisibility={change}>
          <Failed op={current()!} />
        </view>
      );
    const [width, resize] = createSignal(0);
    return (
      <view
        class="h-9 items-center gap-2 pl-3 pr-1 rounded-full bg-selected overflow-hidden shrink-0"
        style={{ minWidth: compact ? 78 : 168 }}
        onLayout={resize}
        onVisibility={change}
      >
        <view
          class="absolute inset-0"
          style={() => ({
            background: tone(colors.accent) + "33",
            x: ((value() ?? 0) - 1) * width(),
            opacity: width() && value() != null ? 1 : 0,
            settle: motion() === "full" ? "smooth" : undefined,
            settleDuration: 150,
          })}
        />
        <view class="grow items-center gap-1.5 text-caption tabular-nums">
          {!compact && <view>{() => transferred(current()) || t(label())}</view>}
          {() => (value() != null ? <view>{percent(value()!)}</view> : visible() && <Spinner />)}
        </view>
        <view
          class="size-7 rounded-full items-center justify-center hover:bg-hover active:bg-selected"
          accessibility={{ role: "button", label: t("progress-cancel") }}
          onClick={cancel}
        >
          <Icon name="x" size={14} />
        </view>
      </view>
    );
  };
}

export function ActivityFor({ keys, idle, compact }: { keys: string[]; idle: () => Child; compact?: boolean }) {
  return <InlineProgress current={activityFor(keys)} idle={idle} compact={compact} />;
}

export function FileProgress({ idle }: { idle: () => Child }) {
  const current = createMemo(() => {
    const id = accepted()?.data;
    return id === undefined ? undefined : activity()?.find((op) => op.id === id);
  });
  return <InlineProgress current={current} idle={idle} />;
}

function SidebarLine({ value }: { value: Accessor<number | null | undefined> }) {
  const [width, resize] = createSignal(0);
  const [visible, show] = createSignal(false);
  const [end, flip] = createSignal(false);
  const unknown = createMemo(() => value() == null);
  createEffect(() => {
    if (visible() && unknown() && displaysOn() && motion() === "full") {
      onCleanup(every(800, () => flip((v) => !v)));
    }
  });
  return (
    <view class="h-1 rounded-full bg-selected overflow-hidden" onLayout={resize} onVisibility={show}>
      <view
        class="h-1 rounded-full"
        style={() => ({
          background: colors.accent,
          width: unknown() ? "32%" : "100%",
          x: width() * (unknown() ? (end() ? 0.68 : 0) : value()! - 1),
          settle: motion() === "full" ? "smooth" : undefined,
          settleDuration: unknown() ? 780 : 160,
        })}
      />
    </view>
  );
}

function queuePosition(current: Accessor<number | undefined>) {
  const positions = new Map<number, number>();
  const total = createMemo(() => {
    const jobs = activity() ?? [];
    if (!jobs.some((op) => op.state !== "failed" && positions.has(op.id))) positions.clear();
    for (const op of jobs) {
      if (op.state !== "failed" && !positions.has(op.id)) positions.set(op.id, positions.size + 1);
    }
    return positions.size;
  });
  return createMemo(() => {
    const id = current();
    if (id === undefined || total() < 2) return "";
    const index = positions.get(id);
    return index ? t("operation-position", { index, total: total() }) : "";
  });
}

export function SidebarProgress() {
  const hidden = createMemo(() => activity()?.filter((op) => !inline().has(op.id)) ?? []);
  const current = createMemo(
    () => hidden().find((op) => op.state === "running") ?? hidden().find((op) => op.state === "failed"),
  );
  const { id, failed, stage: label, fraction: value, cancel } = createActivity(current);
  const position = queuePosition(id);
  return () => {
    const job = id();
    if (job === undefined) return null;
    const op = () => current()!;
    if (failed())
      return (
        <view class="items-center px-3 gap-2">
          <Failed op={op()} />
          <view class="grow min-w-0 text-body truncate">{op().title}</view>
        </view>
      );
    const title = untrack(op).title;
    return (
      <view class="flex-col gap-1.5 shrink-0 mx-3 py-2">
        <view class="items-center gap-2 text-caption">
          <view class="grow min-w-0 truncate">{() => t(label() + ".named", { name: title })}</view>
          <view class="shrink-0 text-muted tabular-nums">
            {() => [position(), value() == null ? "" : percent(value()!)].filter(Boolean).join(" ")}
          </view>
          <view
            class="size-6 items-center justify-center rounded-full hover:bg-hover active:bg-selected"
            accessibility={{ role: "button", label: t("progress-cancel") }}
            onClick={cancel}
          >
            <Icon name="x" size={13} />
          </view>
        </view>
        <SidebarLine value={value} />
        {() => {
          const amount = transferred(current());
          return amount && <view class="text-caption text-muted tabular-nums">{amount}</view>;
        }}
      </view>
    );
  };
}

function Closed({ name, error, data, show, close }: Response<Failure> & ClosedProps) {
  const added = data?.package;
  const needed = data?.missing && t("open-failed-need", { ...data.missing });
  const message =
    error ??
    (needed
      ? added
        ? t("open-failed-missing-package", { needed, package: added })
        : t("open-failed-missing", { needed })
      : t(data?.crashed ? "open-failed-crashed" : "open-failed-closed"));
  const add = (name: string) => {
    close();
    show({
      id: "package/" + name,
      name,
      package: name,
      origin: "fedora",
      kind: "app",
      summary: "",
      icon: "",
    });
  };
  return (
    <Dialog
      title={t("open-failed-title", { name })}
      onClose={close}
      actions={
        <>
          <Button label={t("ui-dialog-close")} onClick={close} />
          {added && <Button primary label={t("open-failed-add", { name: added })} onClick={() => add(added)} />}
        </>
      }
    >
      <view>{message}</view>
      {!!data?.output.length && <view class="text-body text-muted">{data.output.join("\n")}</view>}
    </Dialog>
  );
}

interface ClosedProps {
  name: string;
  show: (item: Item) => void;
  close: () => void;
}

/** Says why an app that was just opened didn’t stay open. */
export function listenToFailures(show: (item: Item) => void) {
  createEffect(() => {
    const reply = opened();
    if (reply?.error || reply?.data)
      untrack(() => openDialog((close) => <Closed {...reply} show={show} close={close} />));
  });
}
