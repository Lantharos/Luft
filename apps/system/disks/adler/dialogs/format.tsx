import { createSignal } from "@lantharos/adler";
import { Button, bytes, colors, Dialog, Icon, openDialog, PictureTile, t, TextField, Tiles, ToggleTile } from "@luft/kontur";
import { DrivePicture } from "../drawings/drive.tsx";
import type { Drive } from "../state/types.ts";

type Purpose = "everywhere" | "linux" | "other";

const pictures: Record<Purpose, string[]> = {
  everywhere: ["monitor", "camera", "tv"],
  linux: ["hard-drive"],
  other: ["sliders-horizontal"],
};

function FormatDialog({ drive, close }: { drive: Drive; close: () => void }) {
  const [purpose, setPurpose] = createSignal<Purpose>("everywhere");
  const [name, setName] = createSignal("");
  const [encrypt, setEncrypt] = createSignal(false);
  const [overwrite, setOverwrite] = createSignal(false);
  return (
    <Dialog
      title={t("disks-format-drive-title")}
      size="medium"
      onClose={close}
      actions={
        <>
          <Button label={t("disks-cancel")} onClick={close} />
          <Button primary destructive label={t("disks-format-action")} onClick={close} />
        </>
      }
    >
      <view class="items-center gap-4">
        <DrivePicture kind={drive.kind} />
        <view class="grow min-w-0 text-body text-muted">
          {t("disks-format-drive-loss", { drive: drive.name, size: bytes(drive.size) })}
        </view>
      </view>
      <TextField
        label={t("disks-name")}
        placeholder={t("disks-name")}
        value={name}
        onChange={setName}
      />
      <PictureTile
        label={t("disks-format-purpose")}
        current={purpose}
        options={[
          ["everywhere", t("disks-format-purpose-everywhere")],
          ["linux", t("disks-format-purpose-linux")],
          ["other", t("disks-format-purpose-other")],
        ]}
        choose={setPurpose}
        picture={(id, selected) => (
          <view class="items-center gap-2" style={{ height: 40 }}>
            {pictures[id].map((icon) => (
              <Icon name={icon} size={id === "everywhere" ? 22 : 28} color={() => (selected() ? colors.accent : colors.text)} />
            ))}
          </view>
        )}
      />
      <Tiles>
        <ToggleTile icon="lock" label={t("disks-format-encrypt")} checked={encrypt} onChange={setEncrypt} />
        <ToggleTile icon="eraser" label={t("disks-format-overwrite")} checked={overwrite} onChange={setOverwrite} />
      </Tiles>
    </Dialog>
  );
}

export const openFormat = (drive: Drive) => openDialog((close) => <FormatDialog drive={drive} close={close} />);
