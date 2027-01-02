import { createEffect, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { notify } from "@lantharos/kontur";
import { openNewLayout } from "../dialogs/newLayout.tsx";
import { openNewMethod } from "../dialogs/newMethod.tsx";
import type { Made } from "./library.ts";
import { openPage, page, startPage, type Page } from "./page.ts";

/** What the window was opened with. */
interface Launch {
  link: string | null;
  opened: Made[];
  failed: string[];
}

const launch = feed<Launch>("keyboards.launch");

/** The page a link leads to, or a dialog over the one that’s open. */
function follow(link: string): Page | undefined {
  const [path = "", query = ""] = link.split("?");
  const [kind, id] = path.split("/");
  if (!id) return;
  if (id === "new" && kind === "layout") {
    const from = query.split("&").find((part) => part.startsWith("from="));
    openNewLayout(from ? decodeURIComponent(from.slice(5)) : undefined);
  } else if (id === "new" && kind === "method") openNewMethod();
  else if (kind === "layout" || kind === "method" || kind === "view") return { kind, id: decodeURIComponent(id) };
}

export function followLaunch() {
  createEffect(() => {
    const arrived = launch();
    if (!arrived) return;
    untrack(() => {
      const { link, opened, failed } = arrived;
      const next = opened.at(-1) ?? (link ? follow(link) : undefined);
      if (next) void openPage(next);
      else if (!page()) void openPage(startPage());
      if (failed.length) notify({ title: failed.join(" "), icon: "triangle-alert" });
    });
  });
}
