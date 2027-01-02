import { batch, createMemo, createSignal, type Accessor } from "@lantharos/adler";
import { bytes, t } from "@lantharos/kontur";
import type { Item } from "../catalog.ts";
import { inventory, type Entry, type Source } from "../commands.ts";
import { extensionNames } from "./extensions.tsx";
import { installedRecord } from "./launcher.ts";

export const sections = ["apps", "packages", "extensions"] as const;
type LibrarySection = (typeof sections)[number];
const [librarySection, choose] = createSignal<LibrarySection>("apps");
const [chosen, filter] = createSignal<Format>("any");
export { librarySection };

export const chooseLibrary = (section: LibrarySection) =>
  batch(() => {
    choose(section);
    filter("any");
  });

/** The kinds of apps to pick from. */
type Format = "any" | "store" | "flatpak" | "appImage" | "folder" | "debian";

export function formatName(format: Format) {
  if (format === "appImage") return "AppImage";
  if (format === "flatpak") return "Flatpak";
  if (format === "debian") return ".deb";
  return t(`installed-kind-${format}`);
}

function formatOf({ source, listing }: Entry): Format | undefined {
  if (listing || source === "sabine") return "store";
  return source === "system" || source === "storeTool" || source === "extension" ? undefined : source;
}

function sectionOf(source?: Source): LibrarySection {
  if (source === "extension") return "extensions";
  return source === "system" || source === "storeTool" ? "packages" : "apps";
}

export const inPackages = (item: Item) => sectionOf(installedRecord(item)?.source) === "packages";

/** What’s installed, sorted into apps, packages and extensions. */
export function createLibrary(installed: Accessor<Item[]>) {
  const sorted = createMemo(() => {
    const records = new Map((inventory() ?? []).map((record) => [record.key, record]));
    return installed().map((item) => {
      const record = records.get(item.record ?? "");
      return {
        item,
        section: sectionOf(record?.source),
        format: record && formatOf(record),
        bytes: record?.size ?? 0,
      };
    });
  });
  const formats = createMemo((): Format[] => [
    "any",
    ...new Set(sorted().flatMap((entry) => (entry.section === "apps" && entry.format ? [entry.format] : []))),
  ]);
  const kind = () => (formats().includes(chosen()) ? chosen() : "any");
  const visible = createMemo(() =>
    sorted().filter(
      (entry) =>
        entry.section === librarySection() && (entry.section !== "apps" || kind() === "any" || entry.format === kind()),
    ),
  );
  const items = createMemo(() => {
    const items = visible().map((entry) => entry.item);
    if (librarySection() !== "extensions") return items;
    const listed = new Set(
      (inventory() ?? []).filter((record) => record.source === "extension").map((record) => record.id),
    );
    const others = extensionNames()
      .filter(({ id }) => !listed.has(id))
      .map(({ id, name }): Item => ({
        id,
        name,
        kind: "extension",
        summary: "",
      }));
    return [...items, ...others].sort((a, b) => a.name.localeCompare(b.name));
  });
  const summary = createMemo(() => {
    if (!inventory() || !items().length) return "";
    const total = visible().reduce((sum, entry) => sum + entry.bytes, 0);
    return t(`installed-count-${librarySection()}${total ? "-size" : ""}`, {
      count: items().length,
      size: bytes(total),
    });
  });
  return { items, formats, kind, filter, summary };
}
