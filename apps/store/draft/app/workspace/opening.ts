import { chooseFolder, createEffect, untrack } from "@lantharos/adler";
import { notify } from "@lantharos/kontur";
import {
  begin,
  chooseFiles,
  newDocument,
  onFoldersChanged,
  onLaunched,
  openPaths,
  remember,
  type Opened,
} from "../commands.ts";
import { expanded, folder, point, refresh, reveal, showFolder } from "../folder/tree.ts";
import { setHome } from "../names.ts";
import { at, current, followDocuments, newTab, openTabs, put, select } from "./tabs.ts";

const say = (problem: string | null) => problem && notify({ title: problem, icon: "triangle-alert" });

function take({ documents, folder, problem }: Opened) {
  if (folder) showFolder(folder);
  if (documents.length) put(documents);
  say(problem);
}

export const openAll = async (paths: string[]) => take(await openPaths(paths));

export async function open(path: string) {
  const known = at(path);
  if (known) select(known);
  else await openAll([path]);
}

export const openFiles = async () => take(await chooseFiles(folder()));

export async function openFolder() {
  const chosen = await chooseFolder({ folder: folder() ?? undefined });
  if (chosen) await openAll([chosen]);
}

export const create = async () => put([await newDocument()]);

/** Opens what was open the last time, and keeps what is open from then on for the next. */
export async function start() {
  const { layout, problem, home } = await begin();
  setHome(home);
  if (layout.folder) showFolder(layout.folder, layout.expanded);
  put(layout.documents, layout.current ?? layout.documents[0]);
  if (!current()) newTab();
  say(problem);
  followDocuments();
  onLaunched((paths) => void openAll(paths));
  onFoldersChanged(refresh);
  createEffect(() => {
    void remember({
      documents: openTabs().map((tab) => tab.open!.document.id),
      current: current()?.open?.document.id ?? null,
      folder: folder(),
      expanded: [...expanded()],
    });
  });
  createEffect(() => {
    const path = current()?.open?.file().path;
    untrack(() => (path ? void reveal(path) : point(null)));
  });
}
