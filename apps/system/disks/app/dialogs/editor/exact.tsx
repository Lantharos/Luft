import { Button, Dialog, Labelled, openDialog, t } from "@lantharos/kontur";
import { Committed } from "../../editor/committed.tsx";
import { place } from "../../editor/edits.ts";
import { limits, neighbours } from "../../editor/limits.ts";
import { end, type Part } from "../../editor/model.ts";
import { layout } from "../../editor/plan.ts";
import { mebibytes, parseSize } from "../../editor/units.ts";

interface AmountProps {
  label: string;
  spoken: string;
  value: () => number;
  commit: (size: number) => void;
  autoFocus?: boolean;
}

function Amount({ label, spoken, value, commit, autoFocus }: AmountProps) {
  return (
    <view class="grow w-0 flex-col">
      <Labelled label={label}>
        <Committed
          autoFocus={autoFocus}
          label={t("disks-editor-size-exact", { label: spoken })}
          value={() => mebibytes(value())}
          commit={(typed) => {
            const size = parseSize(typed);
            if (size !== null) commit(size);
          }}
          trailing={<view class="text-body text-muted pr-3">{t("disks-editor-size-unit")}</view>}
        />
      </Labelled>
    </view>
  );
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Sizes to the mebibyte, for the partition that’s picked. */
function ExactDialog({ part: first, close }: { part: Part; close: () => void }) {
  const part = () => layout()?.parts.find(({ key }) => key === first.key) ?? first;
  const around = () => neighbours(layout()!, part());
  const resize = (size: number) => {
    const { smallest, largest, after } = limits()!;
    place(part(), part().offset, clamp(size, smallest, Math.min(largest, after - part().offset)));
  };
  const shift = (free: number) => {
    const { before, after, movable } = limits()!;
    if (movable) place(part(), clamp(around().before + free, before, after - part().size), part().size);
  };
  return (
    <Dialog
      size="medium"
      title={t("disks-editor-exact-title", { name: first.title })}
      onClose={close}
      actions={<Button primary label={t("disks-done")} onClick={close} />}
    >
      <view class="items-start gap-3">
        <Amount
          label={t("disks-editor-free-before")}
          spoken={t("disks-editor-free-before-label")}
          value={() => part().offset - around().before}
          commit={shift}
        />
        <Amount
          autoFocus
          label={t("disks-editor-size")}
          spoken={t("disks-editor-size")}
          value={() => part().size}
          commit={resize}
        />
        <Amount
          label={t("disks-editor-free-after")}
          spoken={t("disks-editor-free-after-label")}
          value={() => around().after - end(part())}
          commit={(free) => resize(around().after - free - part().offset)}
        />
      </view>
    </Dialog>
  );
}

export const openExact = (part: Part) => openDialog((close) => <ExactDialog part={part} close={close} />);
