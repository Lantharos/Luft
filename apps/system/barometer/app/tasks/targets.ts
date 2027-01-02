import { end, kill, stop, type Task } from "./actions.tsx";
import { openDetails } from "./details.tsx";
import type { Line } from "./tree.ts";

/** What ending, pausing or reprioritizing a line is about. */
export function taskOf(line: Line): Task | null {
  if (line.kind === "group") return null;
  if (line.kind !== "process")
    return { line: `app:${line.entry.key}`, name: line.entry.name, target: { app: line.entry.key } };
  const { name, pid, started } = line.process;
  return { line: line.key, name, target: { processes: [{ pid, started }] } };
}

/** The app of a line, when it runs without a window and can be opened again. */
export function backgroundApp(line: Line) {
  if (line.kind !== "app" || line.entry.group !== "background" || line.entry.key.includes(":")) return null;
  return line.entry.key;
}

/** Ends what a line is about, right away when it’s forced. */
export function finish(line: Line, forced = false) {
  const task = taskOf(line);
  const app = backgroundApp(line);
  if (!task) return;
  if (forced) kill(task);
  else if (app) void stop(app, task);
  else void end(task);
}

export function openDetailsOf(line: Line) {
  const task = taskOf(line);
  if (!task || line.kind === "group") return;
  const pid = line.kind === "process" ? line.process.pid : line.entry.main;
  const app = line.kind === "process" ? line.process.app : line.entry.key;
  if (pid !== null) openDetails({ pid, task, app });
}
