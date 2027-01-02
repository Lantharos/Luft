import { batch, createMemo, createSignal, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { inner, segmentKey } from "../format.ts";
import { held } from "./held.ts";
import { keep } from "./keep.ts";
import { isLuftStorage } from "./partitionTypes.ts";
import type { Drive, OtherSystem, Protection, Segment, Support, Volume } from "./types.ts";

const arrived = feed<Drive[]>("disks.drives");
let known: Drive[] = [];
export const loaded = () => !!arrived();
export const drives = createMemo(() => (known = keep(known, arrived() ?? [])));

const found = feed<OtherSystem[]>("disks.systems");
export const systems = createMemo(() => found() ?? []);

const formats = feed<Support[]>("disks.formats");
export const support = (filesystem: string) => formats()?.find((each) => each.filesystem === filesystem);
export const available = (filesystem: string) => support(filesystem)?.available ?? true;

const reported = feed<Protection>("disks.protection");
const unprotected: Protection = { available: false, autoUnlock: "", drives: {} };
export const protection = () => reported() ?? unprotected;
export const encryptionOf = (volume: Volume) =>
  volume.encryption ? (protection().drives[volume.uuid] ?? null) : null;
/** Once decrypted, a partition still looks encrypted to the system until it’s unmounted. */
export const isEncrypted = (volume: Volume) => !!volume.encryption && encryptionOf(volume)?.state !== "off";

const sysroot = feed<string>("disks.sysroot");
/** Whether this is the partition Luft itself runs from. */
export const holdsLuft = (volume: Volume) => volume.mountPoints.includes(sysroot() ?? "");

/** Whether what’s on it is Luft’s own, which is measured by its parts. */
export const measuredByParts = (volume: Volume) =>
  holdsLuft(volume) || (volume.system && isLuftStorage(volume.partitionType));

const [chosen, choose] = createSignal<string | null>(null);
export const drive = createMemo(() => drives().find(({ id }) => id === chosen()) ?? drives()[0]);

/** What belongs to one drive, and is set aside while another is looked at. */
interface On<T> {
  drive: string;
  value: T;
}
const here = <T,>(kept: On<T> | null) => (kept && kept.drive === drive()?.id ? kept.value : null);

const [picked, pick] = createSignal<On<string> | null>(null);

/** What’s most likely wanted from a drive, which is its free space while something’s waiting to be pasted. */
function likeliest(segments: Segment[]) {
  const size = held()?.size;
  const room = size === undefined ? [] : segments.filter((part) => part.kind === "free" && part.size >= size);
  return largest(room.length ? room : segments);
}

function largest(segments: Segment[]) {
  const volumes = segments.filter(({ kind }) => kind === "volume");
  return (volumes.length ? volumes : segments).reduce((most, part) => (part.size > most.size ? part : most));
}

/** The part of the drive that’s looked at, by its key. */
export const segment = createMemo(() => {
  const key = here(picked());
  const segments = drive()?.segments;
  return key ?? (segments?.length ? segmentKey(likeliest(segments)) : null);
});

export const openDrive = choose;
export const openSegment = (key: string) => pick({ drive: untrack(drive)!.id, value: key });

export function openPart(id: string, key: string) {
  batch(() => {
    choose(id);
    pick({ drive: id, value: key });
  });
}

const [edited, setEdited] = createSignal<On<true> | null>(null);
export const editing = () => !!here(edited());
export const edit = (on: boolean) => setEdited(on ? { drive: untrack(drive)!.id, value: true } : null);

export const driveOf = (id: string) => drives().find((each) => each.id === id);

export const volumesOf = (drive: Drive) =>
  drive.segments.flatMap((part) => (part.kind === "volume" ? [part] : []));

/** A partition as it is now, by its block or the one inside it. */
export const volumeOf = (block: string) =>
  drives()
    .flatMap(volumesOf)
    .find((volume) => volume.block === block || inner(volume).block === block);
