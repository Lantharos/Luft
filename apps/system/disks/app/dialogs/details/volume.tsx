import { createSignal } from "@lantharos/adler";
import { bytes, colors, Icon, NavTile, Problem, Spinner, t, Tiles } from "@lantharos/kontur";
import { checkVolume, repairVolume, type Drive, type Volume } from "../../commands.ts";
import { filesystemName, folderName, inner, isLocked, isProtected, volumeName } from "../../format.ts";
import { holdsLuft, isEncrypted } from "../../state/drives.ts";
import { isLuftStorage, typeName } from "../../state/partitionTypes.ts";
import { createActions, type Actions } from "../../state/work.ts";
import { openStartup } from "../volume/startup.tsx";
import { openFacts, type Fact } from "./facts.tsx";

function formatOf(volume: Volume) {
  if (!isEncrypted(volume)) return filesystemName(volume);
  if (isLocked(volume)) return t("disks-details-locked");
  return t("disks-details-encrypted", { filesystem: filesystemName(volume) });
}

function held(volume: Volume) {
  if (holdsLuft(volume)) return t("disks-details-holds-system");
  return volume.system && isLuftStorage(volume.partitionType) && t("disks-details-holds-files");
}

/** Mending these does more harm than good without someone who knows them well. */
const UNREPAIRABLE = ["btrfs"];

type Found = "sound" | "damaged" | "repaired" | null;

/** Looks for damage to the filesystem, and mends it. */
function CheckTile({ volume, job }: { volume: Volume; job: Actions }) {
  const [found, find] = createSignal<Found>(null);
  const { block, fsType } = inner(volume);
  const check = () =>
    job.run(async () => {
      const sound = await checkVolume(block);
      if (sound !== null) find(sound ? "sound" : "damaged");
    });
  const repair = () =>
    job.run(async () => {
      if (await repairVolume(block)) find("repaired");
    });
  const repairable = !UNREPAIRABLE.includes(fsType);
  return () => {
    const state = found();
    const busy = job.busy();
    const damaged = state === "damaged";
    const act = damaged ? repairable && repair : !state && check;
    const label = () => {
      if (damaged && repairable) return t("disks-check-repair");
      return state ? t("disks-check-found", { state }) : t("disks-check");
    };
    const trailing = () => {
      if (busy) return <Spinner size={16} />;
      return (
        <view class="size-[18px]">
          {state && !damaged && <Icon name="circle-check" size={18} color={colors.accent} />}
        </view>
      );
    };
    return (
      <NavTile
        icon={damaged ? "triangle-alert" : "wrench"}
        label={label()}
        onClick={busy || !act ? undefined : act}
        trailing={trailing()}
      />
    );
  };
}

/** What can be looked after about a partition. */
function Care({ drive, volume, close }: { drive: Drive; volume: Volume; close: () => void }) {
  const { startup } = inner(volume);
  const job = createActions(volume.block);
  return (
    <>
      <Tiles fill>
        {!drive.removable && (
          <NavTile
            icon="power"
            label={t("disks-details-startup")}
            value={startup ? folderName(startup.directory) : t("disks-details-startup-off")}
            onClick={() => {
              close();
              openStartup(volume);
            }}
          />
        )}
        <CheckTile volume={volume} job={job} />
      </Tiles>
      <Problem text={job.problem} />
    </>
  );
}

export function openVolumeDetails(drive: Drive, volume: Volume) {
  const contents = inner(volume);
  const { mountPoints, uuid } = contents;
  const holds = held(volume);
  const type = typeName(volume.partitionType);
  const cared = !isProtected(volume) && !drive.readOnly && contents.usage === "filesystem";
  const facts: Fact[] = [
    [t("disks-details-format"), formatOf(volume)],
    [t("disks-details-size"), t("disks-details-size-bytes", { size: bytes(volume.size), count: volume.size })],
    holds && [t("disks-details-holds"), holds],
    !!mountPoints.length && [t("disks-details-mounted-at"), mountPoints.map(folderName).join(", ")],
    [t("disks-details-device"), volume.device],
    volume.number !== null && [
      t("disks-details-partition"),
      t("disks-details-partition-number", { number: volume.number, device: drive.device }),
    ],
    type && [t("disks-details-partition-type"), type],
    volume.partitionName && [t("disks-details-partition-name"), volume.partitionName],
    volume.uuid && [t("disks-details-uuid"), volume.uuid],
    contents !== volume && uuid && [t("disks-details-contents-uuid"), uuid],
  ];
  openFacts(volumeName(volume), facts, cared ? (close) => <Care {...{ drive, volume, close }} /> : undefined);
}
