import { onKey, shortcutKey, untrack } from "@lantharos/adler";
import { dialogOpen, Panel, panelInset } from "@lantharos/kontur";
import { browsed } from "../shell/viewer.ts";
import { FolderPage } from "./folder.tsx";
import { Pictures } from "./pictures.tsx";
import { searching, startSearch, stopSearch } from "./search.tsx";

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
    <Panel margin={[0, panelInset, panelInset, panelInset]}>
      {() => {
        const folder = browsed();
        return folder ? <FolderPage path={folder} /> : <Pictures />;
      }}
    </Panel>
  );
}
