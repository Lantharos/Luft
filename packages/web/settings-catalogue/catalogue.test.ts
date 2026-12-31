import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Message, parse } from '@fluent/syntax';
import { PAGES } from '@luft/settings-pages';
import { SETTINGS, SETTINGS_ONLY, SYSTEM_SETTINGS, splitKey, type Setting } from './catalogue.js';
import { changesKey, opens, showsMessage } from './shown.js';

const ROOT = join(import.meta.dir, '../../..');
const SETTINGS_APP = join(ROOT, 'apps/system/settings');
const DESKTOP_SCHEMAS = join(ROOT, 'desktop/data/schemas');

function files(folder: string, pattern: RegExp): string[] {
	return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
		const path = join(folder, entry.name);
		if (entry.isDirectory()) return files(path, pattern);
		return pattern.test(entry.name) ? [path] : [];
	});
}

const messages = new Set(
	files(join(SETTINGS_APP, 'locales/en'), /\.ftl$/).flatMap((file) =>
		parse(readFileSync(file, 'utf8'), { withSpans: false })
			.body.filter((entry) => entry instanceof Message)
			.map((entry) => (entry as Message).id.name)
	)
);

const desktopKeys = new Set(
	files(DESKTOP_SCHEMAS, /\.gschema\.xml(\.in)?$/).flatMap((file) => {
		const text = readFileSync(file, 'utf8');
		const keys = new Map([...text.matchAll(/<schema id="([^"]+)"(?:[^>]*[^/])?>([\s\S]*?)<\/schema>/g)].map(([, id, body]) => [id, [...body.matchAll(/<key name="([^"]+)"/g)].map(([, key]) => key)]));
		for (const [, id, base] of text.matchAll(/<schema id="([^"]+)"[^>]*extends="([^"]+)"/g)) keys.set(id, [...(keys.get(id) ?? []), ...(keys.get(base) ?? [])]);
		return [...keys].flatMap(([id, names]) => names.map((name) => `${id} ${name}`));
	})
);

/** Settings shows these only as pictures of their choices, without a name above them. */
const DRAWN = ['appearance.style', 'appearance.glass-material', 'gust.look'];

const pageIds = new Set(PAGES.map((page) => page.id));
const pageTitles = new Set(PAGES.map((page) => page.title));
const keysOf = (setting: Setting) => [setting.key, ...(setting.options ?? []).flatMap((option) => [...Object.keys(option.when ?? {}), ...Object.keys(option.set ?? {})])].filter((key): key is string => !!key);

describe('the settings luft and the review of changes offer', () => {
	test('have one id each', () => {
		const ids = [...SETTINGS, ...SETTINGS_ONLY].map((setting) => setting.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of ids) expect(id).toMatch(/^[a-z]+(\.[a-z0-9-]+)+$/);
	});

	for (const setting of SETTINGS) {
		test(`${setting.id} is on its page in Settings, under the name Settings shows`, () => {
			expect(PAGES.find((page) => page.id === setting.page)?.title).toBe(`settings-page-${setting.page!.split('/').pop()}`);
			const shows = (id: string) => messages.has(id) && showsMessage(setting.page!, id);
			expect(messages.has(setting.title!)).toBe(true);
			const ids = [DRAWN.includes(setting.id) ? undefined : setting.title, setting.group, ...(setting.options ?? []).flatMap((option) => [option.label, option.note])];
			for (const id of ids) if (id) expect(shows(id)).toBe(true);
			for (const key of keysOf(setting)) expect(changesKey(setting.page!, splitKey(key))).toBe(true);
		});
	}

	test('send what only Settings changes to its page', () => {
		for (const only of SETTINGS_ONLY) {
			expect(pageIds.has(only.page)).toBe(true);
			expect(pageTitles.has(only.title)).toBe(true);
			expect(only.page === 'extensions' || opens(only.page) !== undefined).toBe(true);
		}
	});

	test('name only keys the schemas have', () => {
		for (const key of SETTINGS.flatMap(keysOf).filter((key) => key.startsWith('com.lantharos.'))) expect(desktopKeys.has(key)).toBe(true);
	});

	test('say how every setting is kept', () => {
		for (const setting of SETTINGS) {
			const kinds = [setting.key, setting.system, setting.service, setting.options?.some((option) => option.set)].filter(Boolean);
			expect(kinds.length).toBe(1);
			if (setting.system) expect(SYSTEM_SETTINGS).toContain(setting.system);
			if (!setting.key) expect(setting.type).toBeDefined();
		}
	});
});
