import { createSignal } from "@lantharos/adler";
import { Button, bytes, Dialog, openDialog, t } from "@lantharos/kontur";
import { createAt } from "../../editor/edits.ts";
import { ask, cancelled, reasonFor } from "../../state/request.ts";
import type { Drive, Gift, Given, Span } from "../../state/types.ts";
import { createJob, followMove, run } from "../../state/work.ts";
import { Form } from "../ask/form.tsx";
import { Moving } from "../ask/moving.tsx";
import { askToGrow, sayGrown } from "./grow.ts";

function Refused({ reason, make, close }: { reason: string; make: () => void; close: () => void }) {
  return (
    <Dialog
      title={t("disks-give-refused")}
      onClose={close}
      actions={
        <>
          <Button label={t("disks-make-partition")} onClick={make} />
          <Button primary label={t("disks-close")} onClick={close} />
        </>
      }
    >
      <view class="text-body text-muted">{reason}</view>
    </Dialog>
  );
}

interface GiveProps {
  gift: Exclude<Gift, { kind: "refused" }>;
  room: Span;
  close: () => void;
}

function GiveDialog({ gift, room, close }: GiveProps) {
  const title = t("disks-give-title", { size: bytes(room.size) });
  const job = createJob("luft");
  const [moved, follow] = createSignal<ReturnType<typeof followMove>>(() => null);
  const submit = () => {
    const progress = followMove();
    follow(() => progress);
    void job.attempt(async () => {
      try {
        const given = await ask<Given>("systems", "give", { offset: room.offset });
        close();
        if (given.kind === "grown") sayGrown(given.bytes);
        else askToGrow(title, t("disks-give-key"));
      } catch (error) {
        job.explain(cancelled(error) && progress() ? t("disks-admin-needed") : reasonFor(error));
      }
    });
  };
  return (
    <Form title={title} action={t("disks-give-action")} {...{ job, submit, close }}>
      {() => {
        const copying = job.working() && moved()();
        if (copying) return <Moving label={t("disks-give-moving")} progress={() => moved()() ?? copying} />;
        return (
          <view class="text-body text-muted">
            {gift.kind === "move-first"
              ? [
                  t("disks-give-move-first", { name: gift.name, size: bytes(gift.size) }),
                  t("disks-give-move-first-keep-on", { name: gift.name }),
                ].join(" ")
              : t("disks-give-now")}
          </view>
        );
      }}
    </Form>
  );
}

export const roomKey = ({ offset }: Span) => `free:${offset}`;

/** Gives Luft free space, once it’s known what has to happen for it. */
export const openGive = (drive: Drive, room: Span) =>
  run(roomKey(room), async () => {
    const gift = await ask<Gift>("systems", "gift", { offset: room.offset });
    openDialog((close) => {
      if (gift.kind !== "refused") return <GiveDialog gift={gift} room={room} close={close} />;
      const make = () => {
        close();
        createAt(drive, room);
      };
      return <Refused reason={gift.reason} make={make} close={close} />;
    });
  });
