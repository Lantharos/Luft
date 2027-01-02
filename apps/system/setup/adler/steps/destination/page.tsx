import { createMemo, createSignal, requestClose } from "@lantharos/adler";
import {
  Attached,
  attachedGap,
  Button,
  bytes,
  colors,
  ConfirmDialog,
  Dialog,
  openDialog,
  picked as tint,
  Segmented,
  t,
  ToggleTile,
} from "@lantharos/kontur";
import { DrivePicture } from "../../../../disks/adler/drawings/drive.tsx";
import { Page, setInstalling } from "../../frame.tsx";
import { next } from "../../state/flow.ts";
import { drives, install, type Drive } from "../../state/sample.ts";
import { Bar } from "./bar.tsx";
import { drive, erasing, luft, pick, picked, setWhole, whole } from "./state.ts";

const GAP = 8;
const PAD = 14;

function DriveTile({ it, width }: { it: Drive; width: () => number }) {
  const selected = () => picked() === it.id;
  return (
    <view
      class="shrink-0 flex-col items-center rounded-row"
      style={() => ({
        width: width(),
        padding: [18, 12, 14, 12],
        gap: 14,
        background: selected() ? tint() : colors.raised,
        hover: selected() ? undefined : { background: colors.hover },
      })}
      accessibility={() => ({ role: "radio", label: it.name, checked: selected() })}
      onClick={() => pick(it.id)}
    >
      <DrivePicture kind={it.kind} small />
      <view class="w-full flex-col items-center">
        <view class="text-body font-semibold truncate">{it.name}</view>
        <view class="text-caption text-muted truncate">
          {[bytes(it.size), it.windows?.name ?? t("setup-drive-empty")].join(" · ")}
        </view>
      </view>
    </view>
  );
}

const [startup, setStartup] = createSignal(true);
const [clock, setClock] = createSignal(true);
const [bluetooth, setBluetooth] = createSignal(true);

const openWindows = () =>
  openDialog((close) => (
    <Dialog
      title={t("setup-windows-title")}
      onClose={close}
      actions={<Button primary label={t("setup-done")} onClick={close} />}
    >
      <view class="flex-col gap-2">
        <ToggleTile
          icon="power"
          label={t("setup-windows-fast-startup")}
          detail={t("setup-windows-fast-startup-why")}
          checked={startup}
          onChange={setStartup}
        />
        <ToggleTile icon="clock" label={t("setup-windows-clock")} checked={clock} onChange={setClock} />
        <ToggleTile
          icon="bluetooth"
          label={t("setup-windows-bluetooth")}
          detail={t("setup-windows-bluetooth-description", { count: 3 })}
          checked={bluetooth}
          onChange={setBluetooth}
        />
      </view>
    </Dialog>
  ));

const confirm = () =>
  openDialog((close) => {
    const { name, size, windows } = drive();
    const loses = erasing() && !!windows;
    return (
      <ConfirmDialog
        title={
          loses
            ? t("setup-confirm-erase-title", { drive: name })
            : erasing()
              ? t("setup-confirm-empty-title", { drive: name })
              : t("setup-confirm-shrink-title", { size: bytes(size - luft()) })
        }
        detail={[loses && t("setup-confirm-erase-short"), t("setup-confirm-early")].filter(Boolean).join(" ")}
        action={t(loses ? "setup-confirm-erase" : "setup-confirm-install")}
        destructive={loses}
        onConfirm={() => {
          setInstalling(true);
          install();
          close();
          next();
        }}
        onClose={close}
      />
    );
  });

/** Which drive Luft goes on, and how much of it. */
export function Destination() {
  const [width, measure] = createSignal(0);
  const step = () => (width() + GAP) / drives.length;
  const place = (index: number) => {
    const left = Math.round(index * step());
    return { left, width: Math.round((index + 1) * step()) - GAP - left };
  };
  const at = createMemo(() => place(drives.findIndex(({ id }) => id === picked())));
  return (
    <Page
      title={t("setup-destination-choose-title")}
      actions={
        <>
          <Button label={t("setup-destination-try-choice")} onClick={requestClose} />
          <Button primary label={t("setup-destination-install")} onClick={confirm} />
        </>
      }
    >
      <view class="w-full flex-col" style={{ gap: attachedGap }} onLayout={measure}>
        <view focusGroup style={{ gap: GAP }} accessibility={{ role: "group", label: t("setup-drives-label") }}>
          {() => width() > 0 && drives.map((it, index) => <DriveTile it={it} width={() => place(index).width} />)}
        </view>
        {() =>
          width() > 0 && (
            <Attached piece={at} controls={() => ({ left: 0, width: width() })}>
              <view class="w-full flex-col" style={{ padding: [PAD, PAD, PAD, PAD], gap: 12 }}>
                <Bar />
                <view class="items-center gap-2" style={{ minHeight: 36 }}>
                  {() =>
                    drive().windows ? (
                      <Segmented
                        label={t("setup-destination-room")}
                        current={whole}
                        options={[
                          [false, t("setup-destination-beside")],
                          [true, t("setup-destination-whole")],
                        ]}
                        choose={setWhole}
                      />
                    ) : null
                  }
                  {() =>
                    drive().windows &&
                    whole() && <view class="text-body text-danger pl-2">{t("setup-destination-erases")}</view>
                  }
                  <view class="grow" />
                  {() =>
                    !erasing() && <Button label={t("setup-destination-windows")} onClick={openWindows} />
                  }
                  <Button label={t("setup-custom-open-disks")} onClick={() => {}} />
                </view>
              </view>
            </Attached>
          )
        }
      </view>
    </Page>
  );
}
