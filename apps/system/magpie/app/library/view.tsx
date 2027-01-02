import { onKey, shortcutKey, untrack } from "@lantharos/adler";
import { dialogOpen, Panel, panelInset } from "@lantharos/kontur";
import { SongDock } from "../music/dock.tsx";
import { song } from "../music/player.ts";
import { browsed } from "../shell/viewer.ts";
import { Documents } from "./documents.tsx";
import { FolderPage } from "./folder.tsx";
import { Music } from "./music.tsx";
import { Pictures } from "./pictures.tsx";
import { searching, startSearch, stopSearch } from "./search.tsx";
import { section } from "./section.ts";
import { Videos } from "./videos.tsx";

const PAGES = { pictures: Pictures, videos: Videos, music: Music, documents: Documents };

/** Whether the song that plays is at the bottom of the library already. */
export const songDocked = () => !!song() && !browsed() && section() === "music";

/** Everything Magpie finds in the folders of the person, or one folder. */
export function Library() {
  onKey((key) => {
    if (dialogOpen() || untrack(browsed)) return;
    if (key.ctrl && shortcutKey(key) === "f") startSearch();
    else if (key.key === "Escape" && untrack(searching)) stopSearch();
    else return;
    return true;
  });
  return (
    <>
      <Panel margin={() => [0, panelInset, songDocked() ? 0 : panelInset, panelInset]}>
        {() => {
          const folder = browsed();
          if (folder) return <FolderPage path={folder} />;
          const Page = PAGES[section()];
          return <Page />;
        }}
      </Panel>
      {() => songDocked() && <SongDock beside />}
    </>
  );
}
