import { after, createEffect, createSignal, onCleanup, open, untrack } from "@lantharos/adler";
import { Button, Dialog, Icon, SidebarItem, Spinner, colors, t } from "@lantharos/kontur";
import { listen, reload, send } from "./resources.ts";
import type { Approval } from "./types.ts";

const EVERY = 2000;

function request(title: string, first: Approval) {
  const [approval, review] = createSignal(first);
  const [problem, report] = createSignal("");
  const [cancelling, cancel] = createSignal(false);
  return { title, approval, review, problem, report, cancelling, cancel };
}
type Request = ReturnType<typeof request>;

const [asked, update] = createSignal<Request[]>([]);
const [shown, show] = createSignal<Request | null>(null);
const pending = ({ approval }: Request) => approval().status === "pending";

function openPage({ approval }: Request) {
  const { url } = untrack(approval);
  if (url.startsWith("https://")) open(url);
}

/** Opens the page that approves something and waits for the answer, whether its dialog stays open or not. */
export function follow(title: string, first: Approval) {
  const next = request(title, first);
  update((all) => [...all, next]);
  show(next);
  openPage(next);
}

function drop(request: Request) {
  update((all) => all.filter((other) => other !== request));
  if (shown() === request) show(null);
}

export function forgetApprovals() {
  update([]);
  show(null);
}

function watch(request: Request) {
  const { approval, review, report, cancelling, cancel } = request;
  const { id } = untrack(approval);
  let serial = 0;
  const ask = () => {
    serial = send({ view: untrack(cancelling) ? "cancel" : "approval", id });
  };
  let stop = after(EVERY, ask);
  createEffect(() => {
    if (!cancelling()) return;
    stop();
    ask();
  });
  listen(
    () => serial,
    (data, error, state) => {
      if (error && !state && cancelling()) {
        drop(request);
        reload((value) => value + 1);
        return;
      }
      report(error);
      const next = data as Approval;
      if (error || next.status === "pending") {
        cancel(false);
        stop = after(EVERY, ask);
        return;
      }
      const { status } = next;
      const seen = shown() === request && !cancelling();
      if (status === "done" || status === "failed") reload((value) => value + 1);
      if (!seen && (status === "done" || status === "cancelled")) drop(request);
      else review(next);
    },
  );
  onCleanup(() => stop());
}

function mark(outcome: Approval["steps"][number]["outcome"], waiting: boolean) {
  if (outcome === "done") return <Icon name="check" size={16} color={colors.muted} />;
  if (outcome === "failed") return <Icon name="x" size={16} color={colors.danger} />;
  return waiting && <Spinner size={14} color={colors.muted} />;
}

function Details({ request }: { request: Request }) {
  const { title, approval, problem, cancelling, cancel } = request;
  const close = () => (untrack(() => pending(request)) ? show(null) : drop(request));
  return (
    <Dialog
      title={title}
      size="medium"
      onClose={close}
      actions={() =>
        pending(request) ? (
          <>
            <Button label={t("ui-dialog-cancel")} busy={cancelling} onClick={() => cancel(true)} />
            <Button primary label={t("developer-approval-open-again")} onClick={() => openPage(request)} />
          </>
        ) : (
          <Button primary label={t("ui-dialog-done")} onClick={close} />
        )
      }
    >
      {() => {
        const { status, passkey, steps } = approval();
        const waiting = status === "pending";
        return (
          <view class="flex-col gap-3.5">
            <view>{t("developer-approval-" + (waiting ? (passkey ? "passkey" : "browser") : status))}</view>
            {steps.map(({ summary, outcome, detail }) => (
              <view class="gap-2.5">
                <view class="w-[18px] h-5 shrink-0 items-center justify-center">{mark(outcome, waiting)}</view>
                <view class="flex-col grow min-w-0 gap-0.5 text-body">
                  <view>{summary}</view>
                  {detail && <view class="text-danger">{detail}</view>}
                </view>
              </view>
            ))}
          </view>
        );
      }}
      {() => problem() && <view class="text-body text-danger">{problem()}</view>}
    </Dialog>
  );
}

export function Approvals() {
  createEffect(() => {
    for (const request of asked()) if (untrack(() => pending(request))) watch(request);
  });
  return () => {
    const request = shown();
    return request && <Details request={request} />;
  };
}

export function SidebarApprovals() {
  return () =>
    asked()
      .filter((request) => request !== shown())
      .map((request) => (
        <SidebarItem
          icon="circle-alert"
          label={request.title}
          leading={() => (pending(request) ? <Spinner /> : <Icon name="circle-alert" size={18} />)}
          onClick={() => show(request)}
        />
      ));
}
