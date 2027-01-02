import { createEffect, launch, untrack } from "@lantharos/adler";
import { notify } from "@lantharos/kontur";
import { importFiles } from "../commands.ts";
import { openNewLayout } from "../dialogs/newLayout.tsx";
import { openNewMethod } from "../dialogs/newMethod.tsx";
import { openPage, page, startPage, type Page } from "./page.ts";

/** The page a link such as `luft-keyboards:view/de` leads to, or a dialog over the one that’s open. */
function follow(link: string): Page | undefined {
  const [path = "", query = ""] = link.slice(link.indexOf(":") + 1).split("?");
  const [kind, id] = path.split("/");
  if (!id) return;
  if (id === "new" && kind === "layout") {
    const from = query.split("&").find((part) => part.startsWith("from="));
    openNewLayout(from ? decodeURIComponent(from.slice(5)) : undefined);
  } else if (id === "new" && kind === "method") openNewMethod();
  else if (kind === "layout" || kind === "method" || kind === "view") return { kind, id: decodeURIComponent(id) };
}

/** Adds the files the window was opened with, and shows the last one or where the link leads. */
async function arrive(files: string[], link?: string) {
  const { made, problems } = files.length ? await importFiles(files) : { made: [], problems: [] };
  const next = made.at(-1) ?? (link ? follow(link) : undefined);
  if (next) void openPage(next);
  else if (!untrack(page)) void openPage(untrack(startPage));
  if (problems.length) notify({ title: problems.join(" "), icon: "triangle-alert" });
}

export function followLaunch() {
  createEffect(() => {
    const { files, links } = launch();
    untrack(() => void arrive(files, links[0]));
  });
}
