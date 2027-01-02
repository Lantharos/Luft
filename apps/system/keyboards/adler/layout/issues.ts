import { t } from "@lantharos/kontur";
import { caps, type Geometry } from "../board/geometry.ts";
import { altGrKey, composeKey } from "./jobs.ts";
import type { DeadKey, Layout } from "../types.ts";
import { ALTGR } from "../board/levels.ts";
import { placesOf } from "./table.ts";

export interface Issue {
  text: string;
  /** The key it’s about. */
  key?: string;
  level?: number;
  /** The dead key it’s about. */
  dead?: string;
}

const REPEATED_SHOWN = 4;

export function typeable({ keys }: Layout) {
  const characters = new Set<string>();
  for (const { kind, text } of Object.values(keys).flat()) if (kind === "character") characters.add(text);
  return characters;
}

function leadsBack(start: DeadKey, all: DeadKey[]) {
  const seen = new Set<string>();
  const ahead = start.pairs.flatMap(({ next }) => next || []);
  while (ahead.length) {
    const keysym = ahead.shift()!;
    if (keysym === start.keysym) return true;
    if (seen.has(keysym)) continue;
    seen.add(keysym);
    for (const { next } of all.find((each) => each.keysym === keysym)?.pairs ?? []) if (next) ahead.push(next);
  }
  return false;
}

/** What’s wrong with the results of a dead key, by their place. Keys a layout can’t type only count with its `characters`. */
export function pairProblems({ pairs }: DeadKey, characters?: ReadonlySet<string>) {
  const problems = new Map<number, string>();
  const seen = new Set<string>();
  pairs.forEach(({ base, text, next }, index) => {
    const length = [...base].length;
    if (!length) problems.set(index, t("keyboards-pair-no-key"));
    else if (length > 1 || base.codePointAt(0)! > 0xffff) problems.set(index, t("keyboards-pair-one-key"));
    else if (seen.has(base)) problems.set(index, t("keyboards-pair-repeated", { key: base }));
    else if (!text && !next) problems.set(index, t("keyboards-pair-no-result"));
    else if (characters && !characters.has(base) && base !== " ") problems.set(index, t("keyboards-pair-untypeable", { key: base }));
    seen.add(base);
  });
  return problems;
}

function aboutDead(layout: Layout): Issue[] {
  return layout.dead.flatMap((dead) => {
    const { keysym, name } = dead;
    const count = pairProblems(dead).size;
    return [
      ...(placesOf(layout.keys, keysym).length ? [] : [t("keyboards-issue-unplaced", { name })]),
      ...(leadsBack(dead, layout.dead) ? [t("keyboards-issue-loop", { name })] : []),
      ...(count ? [t("keyboards-issue-pairs", { name, count })] : []),
    ].map((text) => ({ text, dead: keysym }));
  });
}

function aboutKeys({ keys }: Layout, geometry: Geometry): Issue[] {
  const typing = caps(geometry).filter(({ label }) => !label);
  const silent = typing.filter(({ name }) => (keys[name] ?? []).every(({ kind }) => kind === "empty"));
  const places = new Map<string, { key: string; level: number }[]>();
  for (const { name: key } of typing)
    keys[key]?.slice(0, ALTGR).forEach(({ kind, text }, level) => {
      if (kind === "character" && text !== " ") places.set(text, [...(places.get(text) ?? []), { key, level }]);
    });
  const repeated = [...places].filter(([, at]) => new Set(at.map(({ key }) => key)).size > 1);
  return [
    ...(silent.length
      ? [{ text: t("keyboards-issue-silent", { count: silent.length }), key: silent[0]!.name, level: 0 }]
      : []),
    ...repeated.slice(0, REPEATED_SHOWN).map(([character, at]) => ({
      text: t("keyboards-issue-repeated", { character, count: at.length }),
      ...at[1],
    })),
  ];
}

function aboutJobs({ options }: Layout, usesAltGr: boolean): Issue[] {
  const key = altGrKey(options);
  if (!usesAltGr || !key || key !== composeKey(options)) return [];
  return [{ text: t("keyboards-issue-shared", { key: t("keyboards-place-" + options.compose) }), key }];
}

/** What a layout has that’s probably a mistake. */
export const issuesOf = (layout: Layout, geometry: Geometry, usesAltGr: boolean): Issue[] => [
  ...aboutDead(layout),
  ...aboutKeys(layout, geometry),
  ...aboutJobs(layout, usesAltGr),
];
