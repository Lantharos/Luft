import { createEffect, untrack } from "@lantharos/adler";
import { feed } from "@lantharos/adler/shell";
import { installedItems, type Page } from "../catalog.ts";
import { reviewAccess } from "../management/preferences.tsx";
import { dialogOpen } from "@lantharos/kontur";
import { chooseLibrary } from "../management/library.ts";
import { inventory } from "./data.ts";

export function route(visit: (destination: Page) => void) {
  const link = feed<{ target: string }>("schelf.route");
  let handled: ReturnType<typeof link>;
  createEffect(() => {
    const request = link();
    if (!request || handled === request || dialogOpen()) return;
    const { target } = request;
    const open = (page: Page) => {
      handled = request;
      untrack(() => visit(page));
    };
    if (target === "updates" || target === "extensions" || target === "installed") return open({ section: target });
    if (target === "installed/extensions" || target.startsWith("installed/extensions/")) {
      const [extension, subpage] = target.slice("installed/extensions/".length).split("/");
      chooseLibrary("extensions");
      return open({ section: "installed", extension: extension || undefined, subpage });
    }
    if (target.startsWith("search?")) return open({ section: "discover", query: target.slice(7).trim() });
    if (target.startsWith("app/")) {
      const id = target.slice(4);
      if (!id || id.includes("/")) return;
      const records = inventory();
      if (!records) return;
      const record = records.find((app) => app.listing === id);
      return open({
        section: "discover",
        product: record ? installedItems([], [record])[0] : { id, name: id, summary: "", icon: "", kind: "app" },
      });
    }
    const delimiter = target.indexOf("?");
    const action = target.slice(0, delimiter);
    const id = target.slice(delimiter + 1);
    if (delimiter < 0 || !id || !["app", "access", "full-access"].includes(action)) return;
    const records = inventory();
    if (!records) return;
    const record =
      action === "app"
        ? records.find((item) => item.desktop === id.replace(/\.desktop$/, "") + ".desktop")
        : (records.find((item) => item.key === "appimage/" + id) ??
          (action === "full-access" ? records.find((item) => item.source === "flatpak" && item.id === id) : undefined));
    handled = request;
    if (!record) return;
    open({ section: "installed", product: installedItems([], [record])[0] });
    if (action !== "app") reviewAccess(record, action === "full-access");
  });
}
