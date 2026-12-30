import { open as openUri } from "@lantharos/adler";
import {
  Button,
  bytes,
  formats,
  Group,
  Loading,
  Meter,
  NavTile,
  openDialog,
  PromptDialog,
  Row,
  Sections,
  t,
  Tiles,
  ValueRow,
} from "@luft/kontur";
import type { About, Storage } from "../shared/types";
import { toggle } from "../shared/controls";
import { Identity } from "../shared/identity";
import type { Navigation } from "../pages";
import { computer } from "../shared/system";
import { tint } from "../shared/tints";
import { appUpdates, updateSchedule } from "../updates/state";
import { UpdateStatus } from "../updates/status";
import { about, aboutProblem, systemName } from "./about";
import { manageDrives, perform } from "./action";
import { ComputerPicture } from "./computer";
import { Diagnostics } from "./diagnostics";
import { managedTile, Management } from "./management";
import { problemsTile } from "./problems";

const gigabytes = new Intl.NumberFormat(formats, { style: "unit", unit: "gigabyte", maximumFractionDigits: 0 });

const deviceName = () => about()?.deviceName || computer().name;

const rename = () =>
  openDialog((close) => (
    <PromptDialog
      title={t("settings-about-rename-title")}
      value={deviceName()}
      action={t("settings-about-rename")}
      onClose={close}
      onSubmit={(name) => {
        if (name !== deviceName()) perform("settings-about-rename-title", { action: "rename", name });
      }}
    />
  ));

function Drive({ total, free, manageable }: Storage) {
  const label = t("settings-about-storage");
  return (
    <view class="flex-col">
      <Row
        icon="hard-drive"
        label={label}
        detail={`${bytes(free)} ${t("settings-system-storage-of", { total: bytes(total) })}`}
      >
        {manageable && !computer().preview && (
          <Button label={t("settings-about-manage-drives")} onClick={manageDrives} />
        )}
      </Row>
      <view class="px-3 pt-1 pb-4">
        <Meter label={label} fraction={() => 1 - free / total} low={() => free / total < 0.05} />
      </view>
    </view>
  );
}

function Specs({ processor, graphics, memory, storage }: About) {
  return (
    <Group>
      {processor && <ValueRow icon="cpu" label={t("settings-about-processor")} value={processor} />}
      {graphics.map((name) => (
        <ValueRow icon="microchip" label={t("settings-about-graphics")} value={name} />
      ))}
      {!!memory && (
        <ValueRow
          icon="memory-stick"
          label={t("settings-about-memory")}
          value={gigabytes.format(memory / 1024 ** 3)}
        />
      )}
      {!!storage?.total && <Drive {...storage} />}
    </Group>
  );
}

export function System({ open, visible }: Navigation) {
  const { preview, os } = computer();
  const updates = visible("updates");
  return (
    <Sections>
      <view class="flex-col gap-3">
        <Identity
          picture={<ComputerPicture />}
          name={deviceName}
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
        {updates && <UpdateStatus />}
        {() => (
          <Tiles>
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
            ].filter(Boolean)}
          </Tiles>
        )}
      </view>
      <Group>{toggle("drives.mount-internal", "settings-about-mount-internal")}</Group>
      {!preview && <Diagnostics />}
      {!preview && <Management />}
    </Sections>
  );
}
