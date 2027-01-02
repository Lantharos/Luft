import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Junk, Message, parse, serializeExpression, Term, type Entry, type Pattern } from '@fluent/syntax';

import { LOCALES } from '../src/locales.js';
import { hardCoded } from './strings.js';
import { cyrillicFileOf, latinFileOf, serbianLatin } from './transliterate.js';

interface Component {
	name: string;
	bundle: string;
	mask: string;
	sources: string[];
}

const ROOT = join(import.meta.dir, '../../..');
const SHARED_BUNDLES: Record<string, string[]> = {
	settings: ['ui', 'settings-pages', 'organization', 'settings-desktop'],
	setup: ['ui', 'organization', 'setup-desktop'],
	meet: ['ui'],
	rover: ['ui', 'rover-desktop'],
	schelf: ['ui', 'settings'],
	terminal: ['ui'],
	barometer: ['ui', 'barometer-desktop'],
	disks: ['ui', 'disks-desktop', 'luft-disks'],
	keyboards: ['ui', 'keyboards-desktop'],
	magpie: ['ui', 'magpie-desktop']
};
const APP_CODE: Record<string, string[]> = {
	settings: ['apps/system/settings/desktop/src', 'services', 'packages/system'],
	rover: ['apps/system/rover/desktop/src'],
	schelf: ['apps/system/schelf/desktop/src', 'apps/system/schelf/core/src', 'packages/system/software'],
	barometer: ['apps/system/barometer/desktop/src'],
	disks: ['apps/system/disks/desktop/src'],
	keyboards: ['apps/system/keyboards/desktop/src'],
	magpie: ['apps/system/magpie/desktop/src'],
	setup: ['apps/system/setup/desktop/src']
};
const SOURCE_FILE = /\.(tsx?|js|svelte|astro|rs|toml|json)$/;
const TEST_FILE = /\.test\.ts$/;
/** How Adler's bindings start, which name every message of an app. */
const BINDINGS = '// Written by Adler';
const ID = `([a-z][a-z0-9-]*)(?:\\.[a-z][a-z0-9-]*)?`;
/** How the names of Kontur's messages start, which the app's types check. */
const KONTUR = 'kontur-';
const REFERENCES = [
	new RegExp(`(?<![\\w.$])t\\(\\s*['"\`]${ID}['"\`](\\s*\\+)?`, 'g'),
	new RegExp(`bindText\\([^,()]+,\\s*['"\`]${ID}['"\`]`, 'g'),
	new RegExp(`\\bt!\\(\\s*[\\w:]+\\s*,\\s*"${ID}"`, 'g'),
	new RegExp(`\\.(?:t|format)\\(\\s*"${ID}"`, 'g')
];

const BUILT = /["'`]([a-z][a-z0-9]*(?:-[a-z0-9]+)*-)(?:["']\s*\+|\$\{)/g;
const SUFFIX = /(?<!\+\s*)(?<![\w.)\]])[\w.]+(?:\([^()]*\))?\s*\+\s*["'`](-[a-z][a-z-]*)["'`]/g;
const SUFFIX_TEMPLATE = /`\$\{[^}]+\}(-[a-z][a-z-]*)`/g;
/** A name that goes on after the id a function was given, such as `${id}-${value}`. */
const JOINED = /`\$\{\w*id\}-\$\{\w+\}`/;
const WORD = /[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*/g;

const components: Component[] = JSON.parse(readFileSync(join(import.meta.dir, '../components.json'), 'utf8'));
const ALLOWED = join(import.meta.dir, '../allowed');
const allowed = new Set(
	(existsSync(ALLOWED) ? readdirSync(ALLOWED) : []).flatMap((name) =>
		readFileSync(join(ALLOWED, name), 'utf8')
			.split('\n')
			.filter(Boolean)
	)
);
const problems: string[] = [];

const fileOf = (component: Component, locale: string) => join(ROOT, component.mask.replace('*', locale));

function walk(path: string): string[] {
	const full = join(ROOT, path);
	if (!existsSync(full)) return [];
	if (!statSync(full).isDirectory()) return SOURCE_FILE.test(full) && !TEST_FILE.test(full) ? [full] : [];
	return readdirSync(full).flatMap((name) => (name === 'node_modules' || name === 'target' ? [] : walk(join(path, name))));
}

function entries(file: string): Entry[] {
	if (!existsSync(file)) return [];
	const body = parse(readFileSync(file, 'utf8'), { withSpans: true }).body;
	for (const entry of body) if (entry instanceof Junk) problems.push(`${relative(ROOT, file)}: can't be parsed near "${entry.content.trim().split('\n')[0]}"`);
	return body.filter((entry) => entry instanceof Message || entry instanceof Term);
}

const idOf = (entry: Message | Term) => (entry instanceof Term ? `-${entry.id.name}` : entry.id.name);

function variables(pattern: Pattern | null, found = new Set<string>()): Set<string> {
	JSON.stringify(pattern, (key, value) => {
		if (value?.type === 'VariableReference') found.add(value.id.name);
		return key === 'span' ? undefined : value;
	});
	return found;
}

const MARKUP = /<[a-zA-Z\/!?][^<>]*>?/g;
const BRACKETED = /^<[^<>\/=]+>$/;

function sourceOf(entry: Message | Term): string {
	return [entry.value, ...entry.attributes.map((attribute) => attribute.value)]
		.flatMap((pattern) => pattern?.elements ?? [])
		.map((element) => (element.type === 'TextElement' ? element.value : `{${serializeExpression(element.expression)}}`))
		.join('');
}

const tagsOf = (text: string) => (text.match(MARKUP) ?? []).map((tag) => tag.replace(/\s+/g, ' ')).join('');

function keepsMarkup(entry: Message | Term, original: Message | Term): boolean {
	const [text, source] = [sourceOf(entry), sourceOf(original)];
	return BRACKETED.test(source) ? BRACKETED.test(text) : tagsOf(text) === tagsOf(source);
}

const english = new Map<string, Map<string, Message | Term>>();
for (const component of components) {
	const messages = new Map<string, Message | Term>();
	for (const entry of entries(fileOf(component, 'en')) as (Message | Term)[]) {
		if (messages.has(idOf(entry))) problems.push(`${component.mask}: ${idOf(entry)} is defined twice`);
		messages.set(idOf(entry), entry);
	}
	english.set(component.name, messages);
}

const bundleIds = new Map<string, Set<string>>();
for (const component of components) {
	const ids = bundleIds.get(component.bundle) ?? new Set<string>();
	for (const id of english.get(component.name)!.keys()) {
		if (ids.has(id)) problems.push(`${component.mask}: ${id} is also defined by another file of the ${component.bundle} bundle`);
		ids.add(id);
	}
	bundleIds.set(component.bundle, ids);
}

const sourcesOf = (component: Component) => component.sources.flatMap(walk).filter((file) => !readFileSync(file, 'utf8').startsWith(BINDINGS));
/** Code whose words can end an id an app builds, such as the values its commands answer with. */
const wordSourcesOf = (bundle: string) => [`apps/system/${bundle}/app/commands.ts`, `apps/store/${bundle}/app/commands.ts`, ...(APP_CODE[bundle] ?? [])].flatMap(walk);
const kebab = (word: string) => word.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replaceAll('_', '-').toLowerCase();
const wordsOf = (text: string) => new Set((text.match(WORD) ?? []).flatMap((word) => [word.toLowerCase(), kebab(word)]));

/** Whether words of the code make up the whole text, such as `square` and `dark` in `square-dark`. */
function madeOf(words: Set<string>, text: string): boolean {
	if (words.has(text)) return true;
	return [...text.matchAll(/-/g)].some(({ index }) => words.has(text.slice(0, index)) && madeOf(words, text.slice(index + 1)));
}

const quoted = (text: string, id: string) => new RegExp(`['"\`]${id}(?:\\.[a-z-]+)?['"\`]`).test(text);

const bundleTexts = new Map<string, string[]>();
for (const component of components) {
	const texts = sourcesOf(component).map((file) => readFileSync(file, 'utf8'));
	bundleTexts.set(component.bundle, [...(bundleTexts.get(component.bundle) ?? []), ...texts]);
}

for (const component of components) {
	const source = english.get(component.name)!;
	for (const locale of LOCALES.filter((locale) => locale !== 'en')) {
		const file = fileOf(component, locale);
		if (!existsSync(file)) {
			problems.push(`${relative(ROOT, file)} is missing`);
			continue;
		}
		for (const entry of entries(file) as (Message | Term)[]) {
			const original = source.get(idOf(entry));
			if (!original) {
				problems.push(`${relative(ROOT, file)}: ${idOf(entry)} isn't in the English file`);
				continue;
			}
			const known = variables(original.value);
			for (const attribute of original.attributes) variables(attribute.value, known);
			for (const name of variables(entry.value)) if (!known.has(name)) problems.push(`${relative(ROOT, file)}: ${idOf(entry)} uses $${name}, which English doesn't have`);
			if (!keepsMarkup(entry, original)) problems.push(`${relative(ROOT, file)}: ${idOf(entry)} must keep exactly the tags English has (${tagsOf(sourceOf(original)) || 'none'})`);
		}
	}

	const files = sourcesOf(component);
	const users = [component.bundle, ...Object.keys(SHARED_BUNDLES).filter((bundle) => SHARED_BUNDLES[bundle].includes(component.bundle))];
	const texts = users.flatMap((bundle) => bundleTexts.get(bundle) ?? []);
	const text = texts.join('\n');
	const suffixed = texts.map((text) => ({ text, suffixes: [...new Set([SUFFIX, SUFFIX_TEMPLATE].flatMap((pattern) => Array.from(text.matchAll(pattern), ([, suffix]) => suffix)))] })).filter(({ suffixes }) => suffixes.length);
	const built = [...new Set([...text.matchAll(BUILT)].map(([, start]) => start))];
	const words = built.length ? wordsOf([text, ...users.flatMap(wordSourcesOf).map((file) => readFileSync(file, 'utf8'))].join('\n')) : new Set<string>();
	const joined = JOINED.test(text);
	const used = (id: string) =>
		quoted(text, id) ||
		(joined && [...id.matchAll(/-/g)].some(({ index }) => quoted(text, id.slice(0, index)) && madeOf(words, id.slice(index + 1)))) ||
		built.some((start) => id.startsWith(start) && madeOf(words, id.slice(start.length))) ||
		suffixed.some(({ text, suffixes }) => suffixes.some((suffix) => id.endsWith(suffix) && quoted(text, id.slice(0, -suffix.length))));
	const visible = new Set([...(bundleIds.get(component.bundle) ?? []), ...(SHARED_BUNDLES[component.bundle] ?? []).flatMap((bundle) => [...(bundleIds.get(bundle) ?? [])])]);
	for (const id of source.keys()) {
		if (id.startsWith('-')) continue;
		if (component.name.startsWith('extension-') && (id === 'extension-name' || id === 'extension-description')) continue;
		if (!used(id)) problems.push(`${component.mask}: ${id} isn't used`);
	}
	for (const file of files) {
		const content = readFileSync(file, 'utf8');
		for (const pattern of REFERENCES) {
			for (const [, id, prefix] of content.matchAll(pattern)) {
				if (id.startsWith(KONTUR)) continue;
				if (prefix ? [...visible].some((key) => key.startsWith(id)) : visible.has(id)) continue;
				problems.push(`${relative(ROOT, file)}: ${id} has no English message`);
			}
		}
		for (const { line, text: literal } of hardCoded(file, content)) {
			const path = relative(ROOT, file);
			if (!allowed.has(`${path}\t${literal}`)) problems.push(`${path}:${line}: "${literal}" should come from a Fluent file`);
		}
	}
}

for (const { mask } of components) {
	if (existsSync(cyrillicFileOf(mask)) && readFileSync(latinFileOf(mask), 'utf8') !== serbianLatin(readFileSync(cyrillicFileOf(mask), 'utf8'))) {
		problems.push(`${mask.replace('*', 'sr-Latn')} isn't the Latin form of the Serbian file; run bun run transliterate in packages/i18n`);
	}
}

if (problems.length) {
	console.error(problems.join('\n'));
	console.error(`\n${problems.length} translation problems`);
	process.exit(1);
}
