import { untrack } from "@lantharos/adler";
import { Button, Dialog, Labelled, openDialog, Select, t, ToggleTile, type IconName } from "@lantharos/kontur";
import { Committed } from "../../editor/committed.tsx";
import { renamePartition, retype, setFlag } from "../../editor/edits.ts";
import type { Part } from "../../editor/model.ts";
import { layout } from "../../editor/plan.ts";
import { FLAGS, typeFor, typeOptions } from "../../state/partitionTypes.ts";

const icons: Record<number, IconName> = { 0: "cpu", 2: "power", 7: "power", 62: "eye-off", 63: "eject" };

/** What the partition table says about the partition that’s picked. */
function SettingsDialog({ part: first, close }: { part: Part; close: () => void }) {
  const part = () => layout()?.parts.find(({ key }) => key === first.key) ?? first;
  const { table } = untrack(layout)!;
  const type = () => part().type || typeFor(table, part().filesystem);
  const label = t("disks-editor-settings-type-label");
  return (
    <Dialog
      title={t("disks-editor-settings")}
      onClose={close}
      actions={<Button primary label={t("disks-done")} onClick={close} />}
    >
      <Labelled label={t("disks-editor-settings-type")}>
        <Select
          wide
          label={label}
          value={type}
          options={typeOptions(table, untrack(type)).map(({ value, label }) => [value, label] as const)}
          onChange={(value) => retype(part(), value)}
        />
      </Labelled>
      {table === "gpt" && (
        <Labelled label={t("disks-editor-settings-name")}>
          <Committed
            label={t("disks-editor-settings-name-label")}
            placeholder={t("disks-editor-settings-name-none")}
            value={() => part().name}
            commit={(name) => renamePartition(part(), name)}
          />
        </Labelled>
      )}
      <view class="flex-col gap-2">
        {FLAGS[table].map(({ bit, message }) => (
          <ToggleTile
            icon={icons[bit]!}
            label={t(message)}
            hint={t(`${message}.description`)}
            checked={() => part().flags.includes(bit)}
            onChange={(on) => setFlag(part(), bit, on)}
          />
        ))}
      </view>
    </Dialog>
  );
}

export const openSettings = (part: Part) => openDialog((close) => <SettingsDialog part={part} close={close} />);
