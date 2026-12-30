import { createMemo, open as openUri, type Child } from "@lantharos/adler";
import { Button, bytes, colors, formats, Icon, Spinner, t } from "@luft/porcelain";
import type { About, Storage } from "../../src/lib/bindings";
import { Group, toggle } from "../controls";
import type { Navigation } from "../pages";
import { more } from "../sections/dashboard";
import { computer, hardware } from "../sections/shared";
import { appUpdates, UpdateStatus, updateSchedule } from "../updates/page";
import { currentWallpaper } from "../visual/desktop";
import { NavTile } from "../visual/navigation";
import { about, Diagnostics, RecentProblems, manageDrives, systemName } from "./diagnostics";
import { EditableName } from "../accounts/name";
import { task } from "./action";
import { ManagedTile, Management } from "./management";

function Computer() {
  const wallpaper = createMemo(currentWallpaper);
  const portable = createMemo(() => hardware()?.battery);
  const metal = { light: "#afada9", dark: "#8b8987" };
  return (
    <view class="items-center justify-center flex-col w-[156px] h-[112px] shrink-0">
      <view
        class="bg-[#111112] rounded-[9px] p-[5px]"
        style={() => ({
          width: portable() ? 132 : 152,
          height: 88,
          borderWidth: 1,
          borderColor: { light: "#454442", dark: "#626160" },
          boxShadow: { y: 4, blur: 10, color: "#00000033" },
        })}
      >
        {() =>
          wallpaper() ? (
            <image class="w-full h-full rounded-[4px]" src={wallpaper()!} fit="cover" />
          ) : (
            <view class="grow items-center justify-center">
              <Icon name="monitor" size={25} color="#ffffff" />
            </view>
          )
        }
      </view>
      {() =>
        portable() ? (
          <view class="w-full h-1.5 rounded-full items-start justify-center" style={{ background: metal }}>
            <view class="w-6 h-0.5 rounded-full bg-[#4f4e4c]" />
          </view>
        ) : (
          <>
            <view class="w-6 h-3" style={{ background: { light: "#9b9995", dark: "#696764" } }} />
            <view
              class="h-1 w-[62px] rounded-full"
              style={{ background: metal, boxShadow: { y: 2, blur: 3, color: "#00000026" } }}
            />
          </>
        )
      }
    </view>
  );
}

function identity() {
  const { name, os, preview } = computer();
  const job = task();
  const device = () => {
    const data = about();
    return data && "deviceName" in data ? data.deviceName : name;
  };
  return (
    <view class="items-center gap-6 flex-wrap py-2 mb-3">
      <Computer />
      <view class="flex-col grow w-0 min-w-[166px] gap-1.5">
        <EditableName
          name={device}
          label={t("settings-about-device-name")}
          edit={t("settings-about-rename")}
          busy={job.busy}
          clear={() => job.fail("")}
          save={preview ? undefined : (name, done) => job.run({ action: "rename", name }, done)}
        />
        {job.message}
        <view class="text-[15px] text-muted">
          {() => {
            const data = about();
            return data && "system" in data ? systemName(data) : os;
          }}
        </view>
      </view>
    </view>
  );
}

function spec(icon: string, key: string, value: Child) {
  return (
    <view class="gap-3 items-center flex-wrap py-2">
      <view class="items-center gap-2.5 min-w-[130px]">
        <Icon name={icon} size={17} color={colors.muted} />
        <view class="text-sm text-muted">{t("settings-about-" + key)}</view>
      </view>
      <view class="grow min-w-[150px] w-0 text-[15px] font-medium">{value}</view>
    </view>
  );
}

function disk({ total, free, manageable }: Storage) {
  return (
    <view class="flex-col gap-2.5 pt-3">
      <view class="items-center flex-wrap gap-2">
        <view class="grow w-0 min-w-[225px] flex-col gap-1">
          <view class="items-center gap-2.5">
            <Icon name="hard-drive" size={17} color={colors.muted} />
            <view class="text-sm text-muted">{t("settings-about-storage")}</view>
          </view>
          <view class="items-center gap-2 flex-wrap">
            <view class="text-[21px] font-semibold tabular-nums">{bytes(free)}</view>
            <view class="text-sm text-muted">{t("settings-system-storage-of", { total: bytes(total) })}</view>
          </view>
        </view>
        {manageable && !computer().preview && (
          <Button label={t("settings-about-manage-drives")} onClick={manageDrives} />
        )}
      </view>
      <view class="bg-selected rounded-full overflow-hidden h-2">
        <view class="rounded-full" style={{ background: colors.accent, width: `${100 * (1 - free / total)}%` }} />
      </view>
    </view>
  );
}

const gigabytes = new Intl.NumberFormat(formats, { style: "unit", unit: "gigabyte", maximumFractionDigits: 0 });

function specs(data: About) {
  return (
    <view class="flex-col">
      {data.processor && spec("cpu", "processor", data.processor)}
      {data.graphics.length > 0 && spec("microchip", "graphics", data.graphics.join("\n"))}
      {!!data.memory && spec("memory-stick", "memory", gigabytes.format(data.memory / 1024 ** 3))}
      {!!data.storage?.total && disk(data.storage)}
    </view>
  );
}

export function System({ open, visible }: Navigation) {
  const { preview } = computer();
  const updates = visible("updates");
  return (
    <>
      {identity()}
      <view class="flex-col bg-raised rounded-[20px] px-5 pt-3 pb-5">
        {() => {
          const data = about();
          if (!data)
            return (
              <view class="items-center justify-center h-[175px]">
                <Spinner />
              </view>
            );
          return "error" in data ? <view class="text-muted text-sm">{data.error}</view> : specs(data);
        }}
      </view>
      {updates && <UpdateStatus />}
      <view class="gap-3 flex-wrap mt-3">
        {updates && (
          <NavTile
            icon="refresh-cw"
            title={t("settings-page-update-settings")}
            value={updateSchedule}
            onClick={() => open("updates")}
          />
        )}
        <NavTile
          icon="store"
          title={t("settings-updates-app-updates")}
          value={appUpdates}
          onClick={() => openUri("schelf:updates")}
        />
        {!preview && <ManagedTile />}
        {!preview && <RecentProblems />}
      </view>
      {more("settings-system-more", () => (
        <>
          <Group>{toggle("drives.mount-internal", "settings-about-mount-internal")}</Group>
          {!preview && <Diagnostics />}
          {!preview && <Management />}
        </>
      ))}
    </>
  );
}
