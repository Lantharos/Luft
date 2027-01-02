import { createSignal } from "@lantharos/adler";
import { Button, bytes, Dialog, openDialog, t } from "@lantharos/kontur";
import { giveToLuft, previewGift, type Drive, type LuftGift, type MoveProgress, type Span } from "../../commands.ts";
import { createAt } from "../../editor/edits.ts";
import { createJob, run } from "../../state/work.ts";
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
  gift: Exclude<LuftGift, { kind: "refused" }>;
  room: Span;
  close: () => void;
}

function GiveDialog({ gift, room, close }: GiveProps) {
  const title = t("disks-give-title", { size: bytes(room.size) });
  const [moved, follow] = createSignal<MoveProgress | null>(null);
  const job = createJob("luft", async () => {
    follow(null);
    const given = await giveToLuft(room.offset, follow);
    if (!given) {
      if (moved()) throw new Error(t("disks-admin-needed"));
      return;
    }
    close();
    if (given.kind === "grown") sayGrown(given.bytes);
    else askToGrow(title, t("disks-give-key"));
  });
  return (
    <Form title={title} action={t("disks-give-action")} submit={job.run} {...{ job, close }}>
      <Moving label={t("disks-give-moving")} progress={() => (job.busy() ? moved() : null)}>
        {gift.kind === "move-first"
          ? [
              t("disks-give-move-first", { name: gift.name, size: bytes(gift.size) }),
              t("disks-give-move-first-keep-on", { name: gift.name }),
            ].join(" ")
          : t("disks-give-now")}
      </Moving>
    </Form>
  );
}

export const roomKey = ({ offset }: Span) => `free:${offset}`;

/** Gives Luft free space, once it’s known what has to happen for it. */
export const openGive = (drive: Drive, room: Span) =>
  run(roomKey(room), async () => {
    const gift = await previewGift(room.offset);
    openDialog((close) => {
      if (gift.kind !== "refused") return <GiveDialog gift={gift} room={room} close={close} />;
      const make = () => {
        close();
        createAt(drive, room);
      };
      return <Refused reason={gift.reason} make={make} close={close} />;
    });
  });
