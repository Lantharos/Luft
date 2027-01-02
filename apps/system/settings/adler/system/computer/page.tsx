import { open as openUri } from "@lantharos/adler";
import {
  bytes,
  FigureTile,
  Loading,
  localized,
  NavTile,
  openDialog,
  PromptDialog,
  Sections,
  Spread,
  t,
  Tiles,
} from "@lantharos/kontur";
import type { About, Storage } from "./types";
import { toggleTile } from "../../shared/controls";
import { Header } from "../../shared/header";
import type { Navigation } from "../../pages";
import { computer } from "../../shared/system";
import { tint } from "../../shared/tints";
import { appUpdates, updateSchedule } from "../updates/state";
import { UpdateStatus } from "../updates/status";
import { about, aboutProblem, systemName } from "./about";
import { manageDrives, perform } from "./action";
import { ComputerPicture } from "./computer";
import { Diagnostics } from "./diagnostics";
import { managedTile, Management } from "./management";
import { problemsTile } from "./problems";

const gigabytes = localized(
  (formats) => new Intl.NumberFormat(formats, { style: "unit", unit: "gigabyte", maximumFractionDigits: 0 }),
);

const deviceName = () => about()?.deviceName || computer().name;

const rename = () =>
  openDialog((close) => (
    <PromptDialog
      title={t("settings-about-rename-title")}
      value={deviceName()}
      confirm={t("settings-about-rename")}
      onClose={close}
      onConfirm={(name) => {
        if (name !== deviceName()) perform("settings-about-rename-title", { action: "rename", name });
      }}
    />
  ));

function Drive({ total, free, manageable }: Storage) {
  return (
    <view class="grow flex-col gap-2">
      <FigureTile
        icon="hard-drive"
        label={t("settings-about-storage")}
        value={bytes(free)}
        detail={t("settings-system-storage-of", { total: bytes(total) })}
        fraction={() => 1 - free / total}
        low={() => free / total < 0.05}
      />
      {manageable && !computer().preview && (
        <NavTile icon="sliders-horizontal" label={t("settings-about-manage-drives")} onClick={manageDrives} />
      )}
    </view>
  );
}

function Specs({ processor, graphics, memory, storage }: About) {
  const parts = [
    processor && <NavTile icon="cpu" label={t("settings-about-processor")} detail={processor} />,
    ...graphics.map((name) => <NavTile icon="microchip" label={t("settings-about-graphics")} detail={name} />),
    !!memory && (
      <NavTile
        icon="memory-stick"
        label={t("settings-about-memory")}
        detail={gigabytes().format(memory / 1024 ** 3)}
      />
    ),
  ];
  return storage?.total ? <Spread>{[<Drive {...storage} />, ...parts]}</Spread> : <Tiles fill>{parts}</Tiles>;
}

export function System({ open, visible }: Navigation) {
  const { preview, os } = computer();
  const updates = visible("updates");
  return (
    <Sections>
      <view class="flex-col gap-3">
        <Header
          picture={<ComputerPicture />}
          title={deviceName}
          detail={() => {
            const data = about();
            return data ? systemName(data) : os;
          }}
          rename={!preview && { label: t("settings-about-rename"), run: rename }}
        />
        {() => {
          const problem = aboutProblem();
          if (problem) return <view class="px-4 text-body text-muted">{problem}</view>;
          const data = about();
          return data ? <Specs {...data} /> : <Loading label={t("settings-page-system")} />;
        }}
      </view>
      <view class="flex-col gap-2">
        {updates && <UpdateStatus open={open} />}
        {() => (
          <Tiles fill>
            {[
              updates && (
                <NavTile
                  icon="refresh-cw"
                  plate={tint("system")}
                  label={t("settings-page-update-settings")}
                  value={updateSchedule}
                  onClick={() => open("updates")}
                />
              ),
              <NavTile
                icon="store"
                plate={tint("system")}
                label={t("settings-updates-app-updates")}
                value={appUpdates}
                onClick={() => openUri("schelf:updates")}
              />,
              !preview && managedTile(),
              !preview && problemsTile(),
              toggleTile("drives.mount-internal", "settings-about-mount-internal", "hard-drive"),
            ]}
          </Tiles>
        )}
      </view>
      {!preview && <Diagnostics />}
      {!preview && <Management />}
    </Sections>
  );
}
