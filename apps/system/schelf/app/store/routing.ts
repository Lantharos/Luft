import { createEffect, createMemo, createSignal, launch, untrack } from "@lantharos/adler";
import { dialogOpen } from "@lantharos/kontur";
import { installedItems, type Page } from "../catalog.ts";
import { inventory, type Entry } from "../commands.ts";
import { chooseLibrary } from "../management/library.ts";
import { openSandbox } from "../options/sandbox.tsx";

const SCHEME = "schelf:";
const EXTENSIONS = "installed/extensions";

const pageOf = (record: Entry) => installedItems([], [record])[0];

/** Where a link leads, or nothing for one that isn’t written right, as any page on the web can have one. */
function read(link: string) {
  try {
    return decodeURIComponent(link.slice(SCHEME.length));
  } catch {
    return undefined;
  }
}

/** The app a link asks something about, such as `schelf:access?org.example.App`. */
function subject(action: string, id: string, records: Entry[]) {
  if (action === "app") return records.find((item) => item.desktop === id.replace(/\.desktop$/, "") + ".desktop");
  return (
    records.find((item) => item.key === "appimage/" + id) ??
    (action === "full-access" ? records.find((item) => item.source === "flatpak" && item.id === id) : undefined)
  );
}

/** Opens the pages links such as `schelf:app/org.example.App` are to, once no dialog is in the way. */
export function route(visit: (destination: Page) => void) {
  const [handled, handle] = createSignal<ReturnType<typeof launch> | null>(null);
  const target = createMemo(() => {
    const request = launch();
    const link = request.links.find((link) => link.startsWith(SCHEME));
    return request !== handled() && link ? read(link) : undefined;
  });
  const open = (page?: Page) =>
    untrack(() => {
      handle(launch());
      if (page) visit(page);
    });
  createEffect(() => {
    const to = target();
    if (!to || dialogOpen()) return;
    if (to === "updates" || to === "extensions" || to === "installed") return open({ section: to });
    if (to === EXTENSIONS || to.startsWith(EXTENSIONS + "/")) {
      const [extension, subpage] = to.slice(EXTENSIONS.length + 1).split("/");
      chooseLibrary("extensions");
      return open({ section: "installed", extension: extension || undefined, subpage });
    }
    if (to.startsWith("search?")) return open({ section: "discover", query: to.slice("search?".length).trim() });
    const records = inventory();
    if (!records) return;
    if (to.startsWith("app/")) {
      const id = to.slice("app/".length);
      if (!id || id.includes("/")) return open();
      const record = records.find((app) => app.listing === id);
      return open({ section: "discover", product: record ? pageOf(record) : { id, name: id, summary: "", kind: "app" } });
    }
    const [, action, id] = to.match(/^(app|access|full-access)\?(.+)$/) ?? [];
    const record = action && id ? subject(action, id, records) : undefined;
    if (!record) return open();
    open({ section: "installed", product: pageOf(record) });
    if (action !== "app") untrack(() => openSandbox(record, action === "full-access"));
  });
}
