import { batch, createEffect, createSignal, launch, windowShown } from "@lantharos/adler";
import { measure, settings } from "./commands.ts";
import { entries, entryOf, processes } from "./monitor/tasks.ts";
import { open, page, TASKS } from "./page.ts";
import { selection } from "./tasks/table.tsx";
import { folded, lines, opened, query, search, toggleGroup } from "./tasks/tree.ts";

const DRIVE_COLUMNS = ["read", "write", "readTotal", "writeTotal"];
const GRAPHICS_COLUMNS = ["gpu", "vram", "encoder", "decoder"];
/** Opens Barometer at an app, as the taskbar’s menu does. */
const SHOW = "barometer:";

const shows = (columns: string[]) => columns.some((column) => settings().columns.includes(column));

/** Measures only what the window shows. */
createEffect(() => {
  void measure({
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

createEffect(() => {
  const link = launch().links.find((link) => link.startsWith(SHOW));
  if (!link) return;
  batch(() => {
    open(TASKS);
    search("");
    want(link.slice(SHOW.length));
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
