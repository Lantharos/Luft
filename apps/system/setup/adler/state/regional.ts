import { batch, createMemo, createSignal, untrack } from "@lantharos/adler";
import * as system from "../commands.ts";
import type { Catalog, Hints, Keyboard } from "../commands.ts";
import {
  countryOf,
  DEFAULT_LANGUAGE,
  formatsIn,
  keyboardFor,
  languageFor,
  languageNamed,
  languageTag,
  type Language,
} from "../regional/languages.ts";
import { namedZones } from "../regional/zones.ts";

type Field = "language" | "keyboard" | "zone";
/** Who set something, the surest last. */
const SURENESS = ["nobody", "network", "computer", "person"] as const;
type Source = (typeof SURENESS)[number];

const sources: Record<Field, Source> = { language: "nobody", keyboard: "nobody", zone: "nobody" };
let located = false;

const [catalog, setCatalog] = createSignal<Catalog>({ keyboards: [], zones: [] });
const [language, setLanguage] = createSignal<Language>(DEFAULT_LANGUAGE);
const [keyboard, setKeyboard] = createSignal<Keyboard>({ layout: "us", variant: "" });
const [zone, setZone] = createSignal("UTC");
const [letters, setLetters] = createSignal("");

export { catalog, keyboard, language, letters, zone };
export const keyboardId = ({ layout, variant }: Keyboard) => [layout, variant].filter(Boolean).join("+");
export const keyboardName = createMemo(
  () => catalog().keyboards.find((entry) => keyboardId(entry) === keyboardId(keyboard()))?.name ?? keyboard().layout,
);
export const zones = createMemo(() => namedZones(catalog().zones, languageTag(language())));
export const city = createMemo(() => catalog().zones.find(({ id }) => id === zone())?.city ?? zone());

const surer = (field: Field, source: Source) => {
  if (SURENESS.indexOf(source) < SURENESS.indexOf(sources[field])) return false;
  sources[field] = source;
  return true;
};

const readCatalog = () => system.catalog().then(setCatalog);
const readLetters = ({ layout, variant }: Keyboard) => system.letters(layout, variant).then(setLetters);

export function chooseLanguage(next: Language, source: Source = "person") {
  if (!surer("language", source) || next === untrack(language)) return;
  setLanguage(next);
  void system.useLanguage(next.locale).then(readCatalog);
}

export function chooseKeyboard(next: Keyboard, source: Source = "person") {
  if (!surer("keyboard", source) || keyboardId(next) === keyboardId(untrack(keyboard))) return;
  setKeyboard(next);
  void readLetters(next);
  void system.setKeyboard(next.layout, next.variant);
}

export function chooseZone(next: string, source: Source = "person") {
  if (!surer("zone", source) || next === untrack(zone)) return;
  setZone(next);
  void system.setZone(next);
}

/** Takes what the systems already on this computer are set to. */
export function suggestFrom(hints: Hints) {
  const country = countryOf(hints.locale);
  const spoken = languageNamed(hints.language) ?? languageFor(country);
  const layout = keyboardFor(country);
  const typed = hints.keyboards[0] ?? (layout ? { layout, variant: "" } : null);
  const lived = hints.timezone ?? untrack(catalog).zones.find(({ code }) => code === country)?.id;
  batch(() => {
    if (spoken) chooseLanguage(spoken, "computer");
    if (typed) chooseKeyboard(typed, "computer");
    if (lived) chooseZone(lived, "computer");
  });
}

/** Asks the network where this is, once it’s online. */
export async function locate() {
  if (located) return;
  const found = await system.locate();
  if (!found) return;
  located = true;
  chooseZone(found, "network");
}

/** Shows what the computer is set to, where nothing has been suggested or chosen meanwhile. */
async function readStanding() {
  const standing = await system.standing();
  batch(() => {
    const spoken = languageNamed(standing.language);
    if (spoken && sources.language === "nobody") setLanguage(spoken);
    if (standing.keyboard && sources.keyboard === "nobody") setKeyboard(standing.keyboard);
    if (standing.zone && sources.zone === "nobody") setZone(standing.zone);
  });
}

export async function start() {
  await Promise.all([readCatalog(), readStanding()]);
  void readLetters(untrack(keyboard));
  await locate();
}

/** Writes dates and numbers as they are where the computer stands, when its language has a way to. */
export async function adoptFormats(formats: string) {
  const country = await system.countryWithoutFormats();
  const region = country && formatsIn(formats, country);
  if (region) await system.setFormats(region);
}
