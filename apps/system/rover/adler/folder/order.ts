import { createSignal } from "@lantharos/adler";
import { formats, localized } from "@lantharos/kontur";
import type { Entry } from "../commands.ts";
import { fileKind } from "../files/classify.ts";
import { kind } from "./entries.ts";
import { group } from "./grouping.ts";

function listedTime(entry: Entry) {
  return entry.trash ? (entry.trash.deleted ?? 0) : entry.timestamp;
}

const collator = localized((_, language) => new Intl.Collator(language, { numeric: true }));

export function fileOrder(special = () => false) {
  type Field = "name" | "kind" | "size" | "modified";
  const [normalField, setNormalField] = createSignal<Field>("name");
  const [specialField, setSpecialField] = createSignal<Field>("modified");
  const [normalDirection, setNormalDirection] = createSignal(false);
  const [specialDirection, setSpecialDirection] = createSignal(true);
  const descending = () => (special() ? specialDirection() : normalDirection());
  const sort = () => (special() ? specialField() : normalField());
  const sortBy = (field: Field) => (special() ? setSpecialField : setNormalField)(field);
  const reverse = (value: boolean) => (special() ? setSpecialDirection : setNormalDirection)(value);
  function order(entries: Entry[]) {
    const field = sort();
    const direction = descending() ? -1 : 1;
    const byDate = special();
    if (byDate ? field === "modified" && direction === -1 : field === "name" && direction === 1) return entries;
    const compare = collator();
    return entries.slice().sort((a, b) => {
      if (!byDate && a.directory !== b.directory) return a.directory ? -1 : 1;
      const primary =
        field === "kind"
          ? compare.compare(a.location ?? kind(a), b.location ?? kind(b))
          : field === "size"
            ? a.bytes - b.bytes
            : field === "modified"
              ? listedTime(a) - listedTime(b)
              : 0;
      return direction * (primary || compare.compare(a.name, b.name));
    });
  }
  const [groupBy, setGroup] = createSignal<"none" | "kind" | "date">("none");
  function grouped(filtered: Entry[], enabled = true) {
    return group(
      filtered,
      enabled ? groupBy() : "none",
      sort() === "modified" && !descending(),
      (entry) => fileKind({ isDir: entry.directory, mimeType: entry.mimeType ?? null }),
      (entry) => listedTime(entry) || null,
      (seconds) => new Date(seconds * 1000).toLocaleString(formats(), { month: "long" }),
    );
  }
  const folderSort = {
    sort: normalField,
    sortBy: setNormalField,
    descending: normalDirection,
    reverse: setNormalDirection,
  };
  return { order, grouped, sort, sortBy, descending, reverse, groupBy, setGroup, folderSort };
}
