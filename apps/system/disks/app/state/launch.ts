import { createEffect, createResource, launch, untrack } from "@lantharos/adler";
import { interrupted, openedWith, type Opened } from "../commands.ts";
import { leaveEditor } from "../dialogs/editor/discard.tsx";
import { openFinishMove } from "../dialogs/editor/finishMove.tsx";
import { openWriteImage } from "../dialogs/images/write.tsx";
import { openGive } from "../dialogs/systems/give.tsx";
import { openRemove } from "../dialogs/systems/remove.tsx";
import { close, openFolder } from "../space/state.ts";
import { drives, loaded, openDrive, openPart, systems } from "./drives.ts";
import { working } from "./work.ts";

/** The largest free space Luft could take, right after it if there’s any. */
function giveRoom() {
  const drive = drives().find(({ luft }) => luft.length) ?? drives().find(({ system }) => system);
  if (!drive) return;
  openDrive(drive.id);
  const next = drive.luft.filter(({ reach }) => reach.kind !== "apart");
  const [room] = (next.length ? next : drive.luft).toSorted((a, b) => b.size - a.size);
  if (room) openGive(drive, room);
}

const locate = ({ drive, block }: NonNullable<Opened["target"]>) =>
  block ? openPart(drive, block) : openDrive(drive);

/** Shows what Disks was opened for, and what was left unfinished. */
export function followLaunch() {
  const asked = () => {
    const { files, links } = launch();
    return files.length + links.length > 0 && { files, links };
  };
  const opened = createResource(asked, ({ files, links }) => openedWith(files, links));

  let shown: Opened | undefined;
  createEffect(() => {
    const now = opened();
    if (!now || !loaded() || now === shown) return;
    shown = now;
    const { target, image, luft, space } = now;
    untrack(() => {
      if (target || luft || space)
        leaveEditor(() => {
          close();
          if (target) locate(target);
          if (luft) giveRoom();
          if (space) openFolder(space);
        });
      if (image) openWriteImage(image);
    });
  });

  let removing: Opened | undefined;
  createEffect(() => {
    const now = opened();
    const system = systems().find(({ id }) => id === now?.system);
    if (!system || now === removing) return;
    removing = now;
    untrack(() => {
      openDrive(system.drive);
      openRemove(system);
    });
  });

  const offered = new Set<string>();
  createEffect(() => {
    const move = interrupted()?.find(({ id }) => !offered.has(id));
    if (!move || !loaded() || working()) return;
    offered.add(move.id);
    untrack(() => {
      const drive = drives().find(({ block }) => block === move.drive);
      if (drive) openDrive(drive.id);
      openFinishMove(move, drive);
    });
  });
}
