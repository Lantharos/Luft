import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Glob } from 'bun';

const APP = join(import.meta.dir, '../../../apps/system/settings/adler');
const read = (file: string) => readFileSync(join(APP, file), 'utf8');

const FILE = /\["([\w/]+)", (?:"(\w+)"|null)(?:, "[\w/]+")?\]/g;
const RENAMED = /^ {2}"?([\w-]+)"?: "(\w+)",$/gm;
const PAGE = /^ {2}(\w+): \{(.*?)\},?$/gms;
const WITHIN = /\bwithin: "(\w+)"/;
const PATH = /\bpath: "([\w/-]+)"/;
const WORD = /["']([a-z0-9-]+)["']/g;

const files = [...read('shell/rows.ts').matchAll(FILE)].map(([, prefix, page]) => ({ prefix, page }));
const renamed = new Map([...read('shell/sections.ts').matchAll(RENAMED)].map(([, name, page]) => [name, page]));
const pages = new Map(
	[...read('pages.tsx').split('export const pages')[1].matchAll(PAGE)].map(([, page, body]) => [page, { within: WITHIN.exec(body)?.[1], path: PATH.exec(body)?.[1] }])
);

const sources = new Map<string, string>();
for (const file of new Glob('*/**/*.{ts,tsx}').scanSync(APP)) {
	const page = files.find(({ prefix }) => file.startsWith(prefix))?.page;
	if (page) sources.set(page, `${sources.get(page) ?? ''}\n${read(file)}`);
}

/** The page of Settings a link opens. */
export function opens(link: string): string | undefined {
	const name = link.split('/').pop()!;
	const page = renamed.get(name) ?? name;
	return pages.has(page) ? page : undefined;
}

/** What the page a link opens is written from, with the pages that share the link and those within a section. */
function source(link: string) {
	const opened = opens(link);
	return [...pages]
		.filter(([page, { within, path }]) => page === opened || within === opened || path === link)
		.map(([page]) => sources.get(page) ?? '')
		.join('\n');
}

/** Whether words the source has make up the whole text, such as `"settings-gust-look-" + look`. */
function madeOf(words: Set<string>, text: string): boolean {
	if (!text || words.has(text)) return true;
	return [...words].some((word) => word && text.startsWith(word) && madeOf(words, text.slice(word.length).replace(/^-/, '')));
}

export function showsMessage(link: string, id: string) {
	const words = [...source(link).matchAll(WORD)].map(([, word]) => word);
	const starts = words.filter((word) => word.startsWith('settings-') && id.startsWith(word));
	const rest = new Set(words.filter((word) => !word.startsWith('settings-')).map((word) => word.replace(/^-/, '')));
	return starts.some((start) => madeOf(rest, id.slice(start.length).replace(/^-/, '')));
}

export function changesKey(link: string, { schema, key }: { schema: string; key: string }) {
	const text = source(link);
	const scope = schema.split('.').pop();
	return new RegExp(`\\.${key}"`).test(text) || (text.includes(`"${scope}." +`) && text.includes(`"${key}"`));
}
