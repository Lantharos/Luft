import { chooseFile, chooseFolder, createEffect, launch, untrack } from "@lantharos/adler";
import { notifyError, t } from "@lantharos/kontur";
import { openable, sendFile, showInFolder, type Item } from "../commands.ts";
import { addSongs } from "../music/follow.ts";
import { enqueue } from "../music/player.ts";
import { pathOf } from "./kinds.ts";
import { awaitShape, unshaped } from "./shape.ts";
import { browse, close, group, nearby, open, openPath, standalone } from "./viewer.ts";

/** Opens files someone dropped, chose, or started the app with. */
export async function openFiles(paths: string[], alone: boolean) {
  const [first, ...rest] = paths;
  if (!first || (await addSongs(paths))) return unshaped();
  await openPath(first, alone);
  const shaped = untrack(group);
  if (shaped !== "visual" && shaped !== "document") unshaped();
  if (untrack(open)?.kind === "audio" && rest.length) await enqueue(rest);
}

export async function chooseToOpen() {
  const path = await chooseFile({ filters: { [t("magpie-dialog-filter")]: await openable() }, folder: nearby() });
  if (path) await openPath(path, standalone());
}

export async function chooseToBrowse() {
  const path = await chooseFolder({ folder: nearby() });
  if (path) await browse(path);
}

export const dropFiles = (uris: string[]) => void openFiles(uris.map(pathOf), untrack(standalone));

/** Opens what the app is started with, also when it runs already. */
export function followLaunches() {
  let first = true;
  createEffect(() => {
    const { files } = launch();
    const again = !first;
    first = false;
    if (files.length) {
      awaitShape();
      void openFiles(files, true);
    }
    else if (again && untrack(standalone)) close();
  });
}

/** What can be done with any file. */
export const fileItems = (item: Item) => [
  { label: t("magpie-send"), icon: "send" as const, onClick: () => void sendFile(item.path).catch(notifyError) },
  {
    label: t("magpie-show-in-folder"),
    icon: "folder-open" as const,
    onClick: () => void showInFolder(item.path).catch(notifyError),
  },
];

