import { after, createSignal, createTask, open } from "@lantharos/adler";
import { Button, Dialog, Icon, SidebarItem, Spinner, colors, t } from "@lantharos/kontur";
import { approval as readApproval, cancelApproval, type Approval, type Outcome } from "../commands.ts";
import { answered, askAgain, Unreachable } from "./answers.ts";

const EVERY = 2000;

const [requests, update] = createSignal<Request[]>([]);
const [shown, show] = createSignal<Request | null>(null);

function createRequest(title: string, first: Approval) {
  const [approval, review] = createSignal(first);
  const { id, url } = first;
  const pending = () => approval().status === "pending";
  const followed = () => requests().includes(request) && pending();

  /** Takes in how it stands. What was decided while its dialog was closed needs no dialog. */
  const settle = (next: Approval, seen: boolean) => {
    if (!followed()) return;
    const { status } = next;
    if (status === "done" || status === "failed") askAgain();
    if (!seen && (status === "done" || status === "cancelled")) drop(request);
    else review(next);
  };
  const looking = createTask(async () => settle(await answered(readApproval(id)), shown() === request));
  const cancelling = createTask(async () => {
    try {
      settle(await answered(cancelApproval(id)), false);
    } catch (error) {
      if (error instanceof Unreachable) throw error;
      drop(request);
      askAgain();
    }
  });
  const problems = [looking.error, cancelling.error];

  const request = {
    title,
    approval,
    pending,
    cancelling: cancelling.busy,
    cancel: () => void cancelling.run(),
    problem: () => problems.find((problem) => problem())?.()?.message,
    openPage() {
      if (url.startsWith("https://")) open(url);
    },
    /** Asks how it stands until that’s decided, whether its dialog stays open or not. */
    watch() {
      after(EVERY, async () => {
        if (!followed()) return;
        if (!cancelling.busy()) await looking.run();
        request.watch();
      });
    },
  };
  return request;
}
type Request = ReturnType<typeof createRequest>;

/** Opens the page that approves something, and waits for the answer. */
export function follow(title: string, first: Approval) {
  const request = createRequest(title, first);
  update((all) => [...all, request]);
  show(request);
  request.openPage();
  request.watch();
}

function drop(request: Request) {
  update((all) => all.filter((other) => other !== request));
  if (shown() === request) show(null);
}

export function forgetApprovals() {
  update([]);
  show(null);
}

function mark(outcome: Outcome | null, waiting: boolean) {
  if (outcome === "done") return <Icon name="check" size={16} color={colors.muted} />;
  if (outcome === "failed") return <Icon name="x" size={16} color={colors.danger} />;
  return waiting && <Spinner size={14} color={colors.muted} />;
}

function Details({ request }: { request: Request }) {
  const { title, approval, pending, problem, cancelling, cancel, openPage } = request;
  const close = () => (pending() ? show(null) : drop(request));
  return (
    <Dialog
      title={title}
      size="medium"
      onClose={close}
      actions={() =>
        pending() ? (
          <>
            <Button label={t("ui-dialog-cancel")} busy={cancelling} onClick={cancel} />
            <Button primary label={t("developer-approval-open-again")} onClick={openPage} />
          </>
        ) : (
          <Button primary label={t("ui-dialog-done")} onClick={close} />
        )
      }
    >
      {() => {
        const { status, passkey, steps } = approval();
        const waiting = status === "pending";
        const standing = status !== "pending" ? status : passkey ? "passkey" : "browser";
        return (
          <view class="flex-col gap-3.5">
            <view>{t(`developer-approval-${standing}`)}</view>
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
  return () => {
    const request = shown();
    return request && <Details request={request} />;
  };
}

export function SidebarApprovals() {
  return () =>
    requests()
      .filter((request) => request !== shown())
      .map((request) => (
        <SidebarItem
          icon="circle-alert"
          label={request.title}
          leading={() => (request.pending() ? <Spinner /> : <Icon name="circle-alert" size={18} />)}
          onClick={() => show(request)}
        />
      ));
}
