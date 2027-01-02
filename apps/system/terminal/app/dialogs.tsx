import { Button, colors, ConfirmDialog, Dialog, formats, Scroll, t } from "@lantharos/kontur";
import type { Danger } from "./workspace/paste.ts";

const LONGEST = 4000;

/** The text in pieces, with what makes it dangerous standing out. */
function marked(text: string, dangers: Danger[]) {
  const shown = text.trimEnd().slice(0, LONGEST);
  const edges = dangers.flatMap(({ from, to }) => (from === undefined ? [] : [from, to!]));
  const cuts = [...new Set([0, ...edges.filter((at) => at < shown.length), shown.length])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((start, index) => {
    const risky = dangers.some(({ from, to }) => from !== undefined && from <= start && start < to!);
    return {
      text: shown.slice(start, cuts[index + 1]).replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "\u{fffd}"),
      color: risky ? colors.danger : colors.text,
      weight: risky ? 700 : 400,
    };
  });
}

interface PasteProps {
  text: string;
  dangers: Danger[];
  onPaste: () => void;
  onClose: () => void;
}

export function PasteDialog({ text, dangers, onPaste, onClose }: PasteProps) {
  return (
    <Dialog
      title={t("terminal-paste-title")}
      size="medium"
      onClose={onClose}
      actions={
        <>
          <Button label={t("terminal-paste-cancel")} onClick={onClose} />
          <Button
            label={t("terminal-paste-confirm")}
            primary
            onClick={() => {
              onClose();
              onPaste();
            }}
          />
        </>
      }
    >
      <view class="flex-col rounded-row bg-recess overflow-hidden" style={{ maxHeight: 220 }}>
        <Scroll>
          <view class="px-3.5 py-3">
            <view
              class="grow min-w-0"
              spans={marked(text, dangers)}
              style={{ family: "mono", fontSize: 13, lineHeight: 1.5 }}
            />
          </view>
        </Scroll>
      </view>
      <view class="flex-col gap-1 text-body text-muted">
        {dangers.map(({ reason }) => (
          <view>{reason}</view>
        ))}
      </view>
    </Dialog>
  );
}

interface CloseProps {
  programs: string[];
  onConfirm: () => void;
  onClose: () => void;
}

export function CloseDialog({ programs, onConfirm, onClose }: CloseProps) {
  const names = [...new Set(programs)];
  return (
    <ConfirmDialog
      title={t("terminal-close-title")}
      detail={t("terminal-close-description", {
        count: names.length,
        programs: new Intl.ListFormat(formats(), { type: "conjunction" }).format(names),
      })}
      confirm={t("terminal-close-confirm")}
      cancel={t("terminal-close-cancel")}
      onConfirm={() => {
        onClose();
        onConfirm();
      }}
      onClose={onClose}
    />
  );
}
