import { untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { openFinishMove } from "../dialogs/editor/finishMove.tsx";
import { edit, openDrive } from "../state/drives.ts";
import type { Drive, InterruptedMove } from "../state/types.ts";

/** The moves that were cut short. */
export const interrupted = feed<InterruptedMove[]>("disks.interrupted");

/** Opens a drive in the editor. One with a move that was cut short has to finish that first. */
export function startEditing(drive: Drive) {
  openDrive(drive.id);
  const move = untrack(interrupted)?.find((move) => move.drive === drive.block);
  if (move) openFinishMove(move, drive);
  else edit(true);
  return !move;
}
