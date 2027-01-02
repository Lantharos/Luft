import { createSignal } from "@lantharos/adler";
import { Button, bytes, Dialog, Empty, openDialog, OptionTile, t, Tiles } from "@lantharos/kontur";
import { DrivePicture } from "../../drawings/drive.tsx";
import { builtIn } from "../../format.ts";
import { drives, openDrive } from "../../state/drives.ts";
import { ask } from "../../state/request.ts";
import type { ChosenImage, Drive } from "../../state/types.ts";
import { run } from "../../state/work.ts";
import { confirm } from "../ask/confirm.tsx";

const write = (block: string, { path }: ChosenImage) => ask("images", "write", { block, path });

function erase(drive: Drive, image: ChosenImage) {
  const { name } = image;
  confirm({
    about: drive.block,
    title: t("disks-image-write-confirm", { name, drive: drive.name }),
    detail: t("disks-image-write-loss", { drive: drive.name, size: bytes(drive.size), image: bytes(image.size) }),
    action: t("disks-restore-action"),
    typed: builtIn(drive) ? drive.name : undefined,
    work: () => write(drive.block, image).then(() => openDrive(drive.id)),
  });
}

function WriteDialog({ image, close }: { image: ChosenImage; close: () => void }) {
  const fitting = () => drives().filter(({ system, readOnly, size }) => !system && !readOnly && size >= image.size);
  const [picked, pick] = createSignal<string | null>(null);
  const chosen = () => {
    const all = fitting();
    return all.find(({ id }) => id === picked()) ?? (all.length === 1 ? all[0]! : null);
  };
  const go = () => {
    const drive = chosen();
    if (!drive) return;
    close();
    erase(drive, image);
  };
  return (
    <Dialog
      size="medium"
      title={t("disks-image-write-title", { name: image.name })}
      onClose={close}
      actions={
        <>
          <Button label={t("disks-cancel")} onClick={close} />
          <Button primary label={t("disks-continue")} disabled={() => !chosen()} onClick={go} />
        </>
      }
    >
      {() => {
        const all = fitting();
        if (!all.length) return <Empty icon="usb" title={t("disks-image-write-none", { size: bytes(image.size) })} />;
        return (
          <view class="flex-col" focusGroup accessibility={{ role: "group", label: t("disks-drives") }}>
            <Tiles narrowest={200}>
              {all.map((drive) => (
                <OptionTile
                  label={drive.name}
                  detail={bytes(drive.size)}
                  selected={() => chosen()?.id === drive.id}
                  onClick={() => pick(drive.id)}
                >
                  <DrivePicture kind={drive.kind} />
                </OptionTile>
              ))}
            </Tiles>
          </view>
        );
      }}
    </Dialog>
  );
}

/** Asks which drive a disk image goes on. */
export const openWriteImage = (image: ChosenImage) =>
  openDialog((close) => <WriteDialog image={image} close={close} />);

/** Replaces a drive, or one of its partitions, with a disk image that’s chosen first. */
export const restoreImage = (drive: Drive, target: { block: string; name: string }) =>
  run(target.block, async () => {
    const image = await ask<ChosenImage | null>("images", "choose");
    if (!image) return;
    const whole = target.block === drive.block;
    const size = bytes(image.size);
    confirm({
      about: target.block,
      title: t("disks-restore-title", { name: image.name }),
      detail: whole
        ? t("disks-restore-drive", { drive: drive.name, size: bytes(drive.size), image: size })
        : t("disks-restore-partition", { name: target.name, drive: drive.name, image: size }),
      action: t("disks-restore-action"),
      typed: whole && builtIn(drive) ? drive.name : undefined,
      work: () => write(target.block, image),
    });
  });
