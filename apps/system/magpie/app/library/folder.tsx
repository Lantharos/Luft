import { createMemo } from "@lantharos/adler";
import { Empty, t } from "@lantharos/kontur";
import { folderItems, folders } from "../shell/viewer.ts";
import { Albums } from "./albums.tsx";
import { albums, shapes } from "./shots.ts";
import { Wall } from "./wall.tsx";

const BLEED = 16;
const place = { offset: 0 };

/** A folder someone opened, with the folders in it above its files. */
export function FolderPage({ path }: { path: string }) {
  const inside = createMemo(() => folders().map((folder) => ({ ...folder, shots: albums().get(folder.path)?.shots ?? [] })));
  return (
    <Wall
      label={path}
      items={folderItems}
      shape={({ path }) => shapes().get(path)}
      place={place}
      lead={<Albums albums={inside} bleed={BLEED} />}
      empty={() => !inside().length && <Empty icon="folder-open" title={t("magpie-gallery-empty")} />}
    />
  );
}
