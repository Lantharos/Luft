import { batch, createEffect, createMemo, createSignal, untrack } from "@lantharos/adler";
import { closeDialogs } from "@lantharos/kontur";
import type { Destination } from "../pages";
import { requestSection } from "./launch";
import { firstSection, missing, sectionOf } from "./sections";
import { allowedPath, policy, visible } from "./visibility";

interface Entry {
  id: Destination;
  /** The connection being edited, on the network page. */
  profile?: string;
}

/** The pages above this one, so going back from a link leads somewhere. */
function trail(id: Destination): Destination[] {
  const section = sectionOf(id);
  if (section === id) return [id];
  if (id === "shortcuts") return [section, "keyboard", id];
  if (id === "custom" || id === "notificationSounds") return [section, "effects", id];
  if (id === "cursorStore") return [section, "pointer", id];
  return [section, id];
}

const usable = (id: Destination) => visible(id) && (id === "bluetooth" || !missing(id));

export function createHistory(first: Destination) {
  const [entries, setEntries] = createSignal<Entry[]>(trail(first).map((id) => ({ id })));
  const [index, setIndex] = createSignal(entries().length - 1);
  let transition: "back" | "forward" | "section" = "section";

  const current = createMemo<Destination>(() => {
    const { id } = entries()[index()]!;
    if (usable(id)) return id;
    const section = sectionOf(id);
    return visible(section) ? section : (firstSection() ?? "home");
  });
  const profile = createMemo(() => (current() === "network" ? entries()[index()]!.profile : undefined));

  let lastPolicy = policy();
  createEffect(() => {
    if (policy() !== lastPolicy) {
      lastPolicy = policy();
      requestSection();
      closeDialogs();
    }
    const before = untrack(entries);
    if (before.every(({ id }) => usable(id))) return;
    const at = untrack(index);
    const kept: Entry[] = [];
    let next = 0;
    for (const [i, entry] of before.entries()) {
      const gone = !usable(entry.id);
      if (gone && i !== at) continue;
      const page = gone ? { id: untrack(current) } : entry;
      const last = kept.at(-1);
      if (last?.id !== page.id || last.profile !== page.profile) kept.push(page);
      if (i === at) next = kept.length - 1;
    }
    batch(() => {
      setEntries(kept);
      setIndex(next);
    });
  });

  const canBack = () => index() > 0;
  const canForward = () => index() + 1 < entries().length;
  const move = (by: 1 | -1) => {
    if (!(by < 0 ? canBack() : canForward())) return;
    requestSection();
    transition = by < 0 ? "back" : "forward";
    setIndex((i) => i + by);
  };

  /** Shows a page, and the part of it that `path` names. */
  const open = (id: Destination, path?: string, connection?: string) =>
    batch(() => {
      if (!usable(id) || (path && !allowedPath(path))) return;
      requestSection(path);
      if (current() === id && profile() === connection) return;
      transition = !connection && sectionOf(id) === id ? "section" : "forward";
      setEntries((all) => [...all.slice(0, index() + 1), { id, profile: connection }]);
      setIndex((i) => i + 1);
    });

  return {
    current,
    profile,
    open,
    canBack,
    canForward,
    back: () => move(-1),
    forward: () => move(1),
    transition: () => transition,
  };
}
