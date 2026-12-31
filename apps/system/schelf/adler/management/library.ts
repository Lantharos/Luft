import { batch, createMemo, createSignal, type Accessor } from "@lantharos/adler";
import { bytes, t } from "@luft/kontur";
import type { Item } from "../catalog.ts";
import { inventory } from "../store/data.ts";
import { extensionNames } from "./extensions.tsx";
import { installedRecord } from "./launcher.ts";

export const sections = ["apps", "packages", "extensions"] as const;
type LibrarySection = (typeof sections)[number];
const [librarySection, choose] = createSignal<LibrarySection>("apps");
const [chosen, filter] = createSignal("any");
export { librarySection };

export const chooseLibrary = (section: LibrarySection) =>
  batch(() => {
    choose(section);
    filter("any");
  });

export function format(key: string) {
  if (key === "appImage") return "AppImage";
  if (key === "flatpak") return "Flatpak";
  if (key === "debian") return ".deb";
  return t("installed-kind-" + key);
}

function sectionOf(source?: string): LibrarySection {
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
      const source = record?.source;
      return { item, section: sectionOf(source), format: record?.listing ? "store" : source, bytes: record?.size ?? 0 };
    });
  });
  const formats = createMemo(() => [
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
        icon: "",
        summary: "",
        description: "",
        keywords: [],
        categories: [],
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
