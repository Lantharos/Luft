import {
  createEffect,
  createMemo,
  createSignal,
  every,
  motion,
  onCleanup,
  tone,
  untrack,
  windowShown,
  type Accessor,
  type Child,
} from "@lantharos/adler";
import { Button, colors, Dialog, Icon, IconButton, openDialog, percent, Spinner, t } from "@lantharos/kontur";
import { stopOperation, type Operation } from "../commands.ts";
import { activityFor, createActivity, observe, queuePosition, unseen } from "./operations.ts";

function inspect(op: Operation) {
  openDialog((close) => {
    const dismiss = () => {
      close();
      void stopOperation(op.id);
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

export function InlineProgress({
  current,
  idle,
  compact,
}: {
  current: Accessor<Operation | undefined>;
  idle: () => Child;
  compact?: boolean;
}) {
  const { id, failed, stage, fraction: value, transferred, cancel } = createActivity(current);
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
          {!compact && <view>{() => transferred() || t(stage()!)}</view>}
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

function SidebarLine({ value }: { value: Accessor<number | null | undefined> }) {
  const [width, resize] = createSignal(0);
  const [visible, show] = createSignal(false);
  const [end, flip] = createSignal(false);
  const unknown = createMemo(() => value() == null);
  createEffect(() => {
    if (visible() && unknown() && windowShown() && motion() === "full") {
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

export function SidebarProgress() {
  const current = createMemo(
    () => unseen().find((op) => op.state === "running") ?? unseen().find((op) => op.state === "failed"),
  );
  const { id, failed, stage, fraction: value, transferred, cancel } = createActivity(current);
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
          <view class="grow min-w-0 truncate">{() => t(`${stage()!}.named`, { name: title })}</view>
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
        {() => transferred() && <view class="text-caption text-muted tabular-nums">{transferred()}</view>}
      </view>
    );
  };
}
