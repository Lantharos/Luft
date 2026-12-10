import { t } from '@luft/i18n';
import { pageKeywords, PAGES, type Page } from '@luft/settings-pages';
import type { Hardware } from '#lib/bindings.js';
import { english } from '#lib/state/english.svelte.js';
import { ROWS } from 'virtual:settings-rows';
import { hiddenByPolicy, hostOf, isShown, linkOf, PANELS, titleOf, type Panel } from './registry';

export interface Found {
	panel: Panel;
	title: string;
	detail: string | null;
	link: string;
}

const reachable = (page: Page, hardware: Hardware) => !hiddenByPolicy(page.id) && isShown(hostOf(page.id), hardware);

const pageTitle = (page: Page, hardware: Hardware) => {
	const host = hostOf(page.id);
	return host.pages[0]?.id === page.id ? titleOf(host, hardware) : t(page.title);
};

export function search(query: string, hardware: Hardware): Found[] {
	const needle = query.trim().toLocaleLowerCase();
	const inEnglish = english.translate;
	const matches = (term: string) => term.toLocaleLowerCase().includes(needle);
	const panels = PANELS.filter((panel) => isShown(panel, hardware) && matches(titleOf(panel, hardware))).map((panel) => ({
		panel,
		title: titleOf(panel, hardware),
		detail: null,
		link: panel.id
	}));
	const seen = new Set<string>(panels.map((found) => found.link));
	const pages = PAGES.filter(
		(page) =>
			!seen.has(linkOf(page.id)) &&
			reachable(page, hardware) &&
			[pageTitle(page, hardware), ...pageKeywords(page, hardware.copilotKey, t, inEnglish)].some(matches)
	).map((page) => ({ panel: hostOf(page.id), title: pageTitle(page, hardware), detail: null, link: linkOf(page.id) }));
	for (const found of pages) seen.add(found.link);
	const settings = ROWS.flatMap((row) => {
		const page = PAGES.find((candidate) => candidate.id === row.page)!;
		const setting = t(row.title);
		const title = pageTitle(page, hardware);
		const found = reachable(page, hardware) && (matches(setting) || Boolean(inEnglish && matches(inEnglish(row.title))));
		const key = `${row.page} ${setting}`;
		if (!found || seen.has(key) || setting === title) return [];
		seen.add(key);
		return [{ panel: hostOf(page.id), title: setting, detail: title, link: linkOf(page.id) }];
	});
	return [...panels, ...pages, ...settings];
}
