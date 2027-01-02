import { batch, createEffect, createSignal, windowShown } from "@lantharos/adler";
import { feed, post } from "@lantharos/adler/shell";
import { ready, settings } from "./monitor/settings.ts";
import { entries, entryOf, processes } from "./monitor/tasks.ts";
import { open, page, TASKS } from "./page.ts";
import { selection } from "./tasks/table.tsx";
import { folded, lines, opened, query, search, toggleGroup } from "./tasks/tree.ts";

const DRIVE_COLUMNS = ["read", "write", "readTotal", "writeTotal"];
const GRAPHICS_COLUMNS = ["gpu", "vram", "encoder", "decoder"];

const shows = (columns: string[]) => columns.some((column) => settings().columns.includes(column));

/** Measures only what the window shows. */
createEffect(() => {
  if (!ready()) return;
  post("barometer.view", {
    page: page(),
    visible: windowShown(),
    expanded: [...opened()],
    system: !folded().has("system"),
    everything: settings().flat || query().trim() !== "",
    disk: shows(DRIVE_COLUMNS),
    gpu: shows(GRAPHICS_COLUMNS),
  });
});

const [wanted, want] = createSignal<string | null>(null);

const asked = feed<{ app: string }>("barometer.show");
createEffect(() => {
  const show = asked();
  if (!show) return;
  batch(() => {
    open(TASKS);
    search("");
    want(show.app);
  });
});

/** Goes to the app that was asked for, once it’s listed. */
createEffect(() => {
  const app = wanted();
  if (!app || !entries()) return;
  const { flat } = settings();
  if (flat && !processes().length) return;
  const entry = entryOf(app);
  if (entry && !flat && folded().has(entry.group)) return toggleGroup(entry.group);
  const line = lines().find((line) =>
    flat ? line.kind === "process" && line.process.app === app : line.key === `app:${app}`,
  );
  if (line) selection.select(line.key);
  want(null);
});
