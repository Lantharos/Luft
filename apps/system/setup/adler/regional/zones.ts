import type { Zone } from "../commands.ts";

/** Every time zone with its country, sorted for whoever reads `language`. */
export function namedZones(zones: Zone[], language: string) {
  const countries = new Intl.DisplayNames(language, { type: "region" });
  const { compare } = new Intl.Collator(language);
  return zones
    .map((zone) => ({ ...zone, country: countries.of(zone.code) ?? zone.code }))
    .sort((a, b) => compare(a.country, b.country) || compare(a.city, b.city));
}
