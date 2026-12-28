import { createEffect, feed, untrack } from "@lantharos/adler";
import { installedItems, type Page } from "../catalog.ts";
import { reviewAccess } from "../management/preferences.tsx";
import { inventory } from "./data.ts";

export function route(visit: (destination: Page) => void, load: () => void) {
  const link = feed<string>("schelf.route");
  let handled = false;
  createEffect(() => {
    const target = link();
    if (!target || handled) return;
    const open = (page: Page) => {
      handled = true;
      untrack(() => visit(page));
    };
    if (target === "updates" || target === "extensions" || target === "installed") return open({ section: target });
    if (target.startsWith("search?")) return open({ section: "discover", query: target.slice(7) });
    if (target.startsWith("app/")) {
      const id = target.slice(4);
      if (id && !id.includes("/"))
        open({
          section: "discover",
          product: { id, name: id, summary: "", icon: "", kind: "app", description: "", categories: [], keywords: [] },
        });
      return;
    }
    const delimiter = target.indexOf("?");
    const action = target.slice(0, delimiter);
    const id = target.slice(delimiter + 1);
    if (delimiter < 0 || !id || !["app", "access", "full-access"].includes(action)) return;
    load();
    const records = inventory();
    if (!records) return;
    const record =
      action === "app"
        ? records.find((item) => item.desktop === id.replace(/\.desktop$/, "") + ".desktop")
        : (records.find((item) => item.key === "appimage/" + id) ??
          (action === "full-access" ? records.find((item) => item.source === "flatpak" && item.id === id) : undefined));
    handled = true;
    if (!record) return;
    open({ section: "installed", product: installedItems([], [], [record])[0] });
    if (action !== "app") reviewAccess(record, action === "full-access");
  });
}
