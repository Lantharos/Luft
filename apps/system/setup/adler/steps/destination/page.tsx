import { createEffect, createMemo, createSignal, requestClose, untrack, windowFocused } from "@lantharos/adler";
import { Attached, attachedGap, Button, Empty, Failure, Loading, Segmented, showMessage, t } from "@lantharos/kontur";
import { openDisks } from "../../commands.ts";
import { askForBox } from "../../dialogs/movingBox.tsx";
import { Page } from "../../frame.tsx";
import {
  drive,
  drives,
  erases,
  prefer,
  roomElsewhere,
  stuck,
  target,
  way,
  ways,
  type Way,
} from "../../state/destination.ts";
import { box, lookAtDrives, survey, surveying, surveyProblem } from "../../state/install.ts";
import { Bar } from "./bar.tsx";
import { confirm } from "./confirm.tsx";
import { explain } from "./stuck.tsx";
import { DriveTile } from "./tile.tsx";
import { WindowsButton } from "./windows.tsx";

const GAP = 8;
const PAD = 14;

const nameOf = (way: Way) =>
  t(
    {
      room: roomElsewhere() ? "setup-destination-room-made" : "setup-destination-beside",
      beside: "setup-destination-beside",
      free: "setup-destination-free",
      whole: "setup-destination-whole",
    }[way],
  );

let inDisks = false;
const arrange = () => {
  inDisks = true;
  openDisks().catch((error: Error) => showMessage(t("setup-disks-failed"), error.message));
};

/** What the picked way onto the drive does, when the bar can’t say it. */
function Consequence() {
  return () => {
    const why = way() === "beside" && stuck(drive()!);
    if (why)
      return (
        <>
          <view class="text-body text-danger pl-2">{t("setup-stuck-" + why)}</view>
          <Button label={t("setup-stuck-help")} onClick={() => explain(why, untrack(drive)!)} />
        </>
      );
    return (
      way() === "whole" && erases() && <view class="text-body text-danger pl-2">{t("setup-destination-erases")}</view>
    );
  };
}

function Controls() {
  return (
    <view class="w-full flex-col" style={{ padding: [PAD, PAD, PAD, PAD], gap: 12 }}>
      <Bar />
      <view class="items-center gap-2" style={{ minHeight: 36 }}>
        {() =>
          ways().length > 1 && (
            <Segmented
              label={t("setup-destination-room")}
              current={() => way()!}
              options={ways().map((way) => [way, nameOf(way)] as const)}
              choose={prefer}
            />
          )
        }
        <Consequence />
        <view class="grow" />
        <WindowsButton />
        <Button label={t("setup-custom-open-disks")} onClick={arrange} />
      </view>
    </view>
  );
}

function Drives() {
  const [width, measure] = createSignal(0);
  const all = untrack(drives);
  const place = (index: number) => {
    const step = (width() + GAP) / all.length;
    const left = Math.round(index * step);
    return { left, width: Math.round((index + 1) * step) - GAP - left };
  };
  const at = createMemo(() => place(all.findIndex(({ block }) => block === drive()!.block)));
  return (
    <view class="w-full flex-col" style={{ gap: attachedGap }} onLayout={measure}>
      <view focusGroup style={{ gap: GAP }} accessibility={{ role: "group", label: t("setup-drives-label") }}>
        {() => width() > 0 && all.map((it, index) => <DriveTile it={it} width={() => place(index).width} />)}
      </view>
      {() =>
        width() > 0 &&
        way() && (
          <Attached piece={at} controls={() => ({ left: 0, width: width() })}>
            <Controls />
          </Attached>
        )
      }
    </view>
  );
}

const LookAgain = () => (
  <Button label={t("setup-custom-look-again")} busy={surveying} onClick={() => void lookAtDrives()} />
);

/** Which drive Luft goes on, and how much of it. */
export function Destination() {
  const asked = createMemo(() => !!survey()?.meet?.movingBox);
  createEffect(() => {
    if (asked() && !untrack(box)) untrack(askForBox);
  });
  createEffect(() => {
    if (!windowFocused() || !inDisks) return;
    inDisks = false;
    void untrack(lookAtDrives);
  });
  return (
    <Page
      title={t("setup-destination-choose-title")}
      actions={
        <>
          <Button label={t("setup-destination-try-choice")} onClick={requestClose} />
          {() => (
            <Button
              primary
              label={t("setup-destination-install")}
              disabled={() => !target() || surveying()}
              onClick={() => confirm(untrack(target)!)}
            />
          )}
        </>
      }
    >
      {() => {
        if (surveyProblem())
          return (
            <Failure
              title={t("setup-destination-failed")}
              reason={surveyProblem()}
              retry={() => void lookAtDrives()}
            />
          );
        if (!survey()) return <Loading label={t("setup-destination-looking")} />;
        if (!drives().length)
          return <Empty icon="hard-drive" title={t("setup-drives-none-short")} action={<LookAgain />} />;
        if (!way())
          return (
            <view class="flex-col items-center gap-6">
              <Drives />
              <LookAgain />
            </view>
          );
        return <Drives />;
      }}
    </Page>
  );
}
