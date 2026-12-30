import type { FileKind } from "../files/classify";
export type Section = { key: string; label: string; count: number };
type Bucket<T> = { key: string; label: string; rank: number; entries: T[] };

const DAY_MS = 86_400_000;
const KINDS: [FileKind, string][] = [
  ["folder", "rover-group-folder"],
  ["document", "rover-group-document"],
  ["image", "rover-group-image"],
  ["video", "rover-group-video"],
  ["audio", "rover-group-audio"],
  ["code", "rover-group-code"],
  ["archive", "rover-group-archive"],
  ["package", "rover-group-package"],
  ["file", "rover-group-file"],
];
const KIND_RANK = new Map(KINDS.map(([kind], index) => [kind, index]));
const KIND_LABEL = new Map(KINDS);

export function group<T>(
  entries: T[],
  groupBy: "kind" | "date" | "none",
  oldestFirst: boolean,
  fileKind: (entry: T) => FileKind,
  dateOf: (entry: T) => number | null,
  t: (id: string) => string,
  month: (seconds: number) => string,
) {
  if (groupBy === "none") return { entries, sections: null };
  const place =
    groupBy === "kind" ? (entry: T) => kindBucket(fileKind(entry), t) : dateBucket(oldestFirst, dateOf, t, month);
  const buckets = new Map<string, Bucket<T>>();
  for (const entry of entries) {
    const { key, label, rank } = place(entry);
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, (bucket = { key, label, rank, entries: [] }));
    bucket.entries.push(entry);
  }
  const ordered = [...buckets.values()].sort((a, b) => a.rank - b.rank);
  return {
    entries: ordered.flatMap((bucket) => bucket.entries),
    sections: ordered.map(({ key, label, entries }) => ({ key, label, count: entries.length })),
  };
}

function kindBucket(kind: FileKind, t: (id: string) => string) {
  return { key: kind, label: t(KIND_LABEL.get(kind)!), rank: KIND_RANK.get(kind)! };
}

function dateBucket<T>(
  oldestFirst: boolean,
  dateOf: (entry: T) => number | null,
  t: (id: string) => string,
  month: (seconds: number) => string,
) {
  const now = new Date();
  const today = new Date(now).setHours(0, 0, 0, 0);
  const thisYear = now.getFullYear();
  const direction = oldestFirst ? 1 : -1;
  const recent: [number, string, string][] = [
    [today, "today", t("rover-group-today")],
    [today - DAY_MS, "yesterday", t("rover-group-yesterday")],
    [today - 7 * DAY_MS, "week", t("rover-group-week")],
    [today - 30 * DAY_MS, "month", t("rover-group-month")],
  ];
  return (entry: T) => {
    const seconds = dateOf(entry);
    if (seconds === null) return { key: "unknown", label: t("rover-group-no-date"), rank: Infinity };
    const time = seconds * 1000;
    const recently = recent.find(([start]) => time >= start);
    if (recently) return { key: recently[1], label: recently[2], rank: recently[0] * direction };
    const date = new Date(time);
    const year = date.getFullYear();
    if (year === thisYear) {
      const start = new Date(year, date.getMonth(), 1).getTime();
      return { key: `month-${date.getMonth()}`, label: month(seconds), rank: start * direction };
    }
    return { key: `year-${year}`, label: String(year), rank: new Date(year, 0, 1).getTime() * direction };
  };
}
