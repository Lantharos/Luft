import { createMemo } from "@lantharos/adler";
import { Button, bytes, MenuButton, t } from "@lantharos/kontur";
import { advancing, brief, changing } from "../dialogs/encryption/progress.ts";
import { resume } from "../dialogs/encryption/manage.tsx";
import { openUnlock } from "../dialogs/encryption/unlock.tsx";
import { openFormat } from "../dialogs/format/format.tsx";
import { openGive, roomKey } from "../dialogs/systems/give.tsx";
import { openRemove } from "../dialogs/systems/remove.tsx";
import { tooBig } from "../editor/clipboard.ts";
import { createAt } from "../editor/edits.ts";
import { freeOn, inner, isLocked, isProtected, jobText, volumeName } from "../format.ts";
import { openVolume } from "../space/state.ts";
import { drive, encryptionOf, measuredByParts, systems, volumeOf } from "../state/drives.ts";
import { explorable } from "../state/partitionTypes.ts";
import { ask, askToOpen } from "../state/request.ts";
import type { Volume } from "../state/types.ts";
import { busy, run } from "../state/work.ts";
import { Bar } from "./bar.tsx";
import { volumeMenu } from "./menus.ts";
import { Paste, pasteable } from "./paste.tsx";
import { current } from "./pieces.ts";

export const openIn = (volume: Volume) =>
  run(volume.block, () => askToOpen("volumes", "open", { path: inner(volume).mountPoints[0] }));

const mount = (volume: Volume) => run(volume.block, () => ask("volumes", "mount", { block: inner(volume).block }));

/** What’s most likely wanted from a partition. */
function primary(volume: Volume): [action: string, run: () => void] | null {
  const { usage, mountPoints } = inner(volume);
  if (isProtected(volume) || drive()!.readOnly) return null;
  if (isLocked(volume)) return ["unlock", () => openUnlock(volume)];
  const encryption = encryptionOf(volume);
  if (encryption && changing(encryption) && !advancing(encryption))
    return ["resume", () => run(volume.block, () => resume(volume))];
  if (!usage) return ["format", () => openFormat(drive()!, volume)];
  if (usage !== "filesystem") return null;
  return mountPoints.length ? ["open", () => openIn(volume)] : ["mount", () => mount(volume)];
}

/** What’s going on with a partition, if anything. */
function activity(volume: Volume) {
  const job = volume.job ?? inner(volume).job;
  if (job) return { text: jobText(job), working: true };
  const encryption = encryptionOf(volume);
  if (!encryption || !changing(encryption)) return null;
  return { text: brief(encryption), working: advancing(encryption) };
}

function OfVolume({ volume, named }: { volume: Volume; named: boolean }) {
  const main = primary(volume);
  const going = activity(volume);
  const system = systems().find(({ parts }) => parts.some(({ block }) => block === volume.block));
  const free = freeOn(volume);
  const room = free === null ? undefined : t("disks-free", { size: bytes(free) });
  const name = volumeName(volume);
  return (
    <Bar
      text={going?.text ?? (named ? room : [name, bytes(volume.size)].join(" · "))}
      working={going?.working}
    >
      {main && (
        <Button primary label={t("disks-action-" + main[0])} busy={() => busy(volume.block)} onClick={main[1]} />
      )}
      {(explorable(volume) || measuredByParts(volume)) && <Button label={t("disks-space-using")} onClick={() => openVolume(volume)} />}
      {system && (
        <Button
          label={t("disks-remove-system", { name: system.name })}
          disabled={() => busy(system.id)}
          onClick={() => openRemove(system)}
        />
      )}
      <MenuButton icon="ellipsis" label={t("disks-more", { name })} groups={() => volumeMenu(drive()!, volume)} />
    </Bar>
  );
}

function OfFree({ named }: { named: boolean }) {
  const shown = drive()!;
  const gap = current()!;
  const room = shown.luft.find(({ offset }) => offset === gap.offset);
  return (
    <Bar text={tooBig(gap) ?? (named ? undefined : t("disks-free", { size: bytes(gap.size) }))}>
      {shown.table && !shown.readOnly && <Paste room={gap} />}
      {!shown.readOnly &&
        (shown.table ? (
          <Button primary={!pasteable(gap)} label={t("disks-new-partition")} onClick={() => createAt(shown, gap)} />
        ) : (
          <Button primary label={t("disks-action-format-drive")} onClick={() => openFormat(shown)} />
        ))}
      {room && (
        <Button
          label={t("disks-free-give-luft")}
          busy={() => busy(roomKey(room))}
          onClick={() => openGive(shown, room)}
        />
      )}
    </Bar>
  );
}

/** What can be done about the piece that’s picked. */
export function Look({ named }: { named: boolean }) {
  const { key } = current()!;
  const volume = createMemo(() => volumeOf(key));
  return () => {
    const shown = volume();
    return shown ? <OfVolume volume={shown} named={named} /> : <OfFree named={named} />;
  };
}
