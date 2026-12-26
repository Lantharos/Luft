import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Catalog, LOCALES, SOURCE_LOCALE } from '@luft/i18n/core';
import { merged } from '@luft/i18n/merge';
import { pageKeywords, PAGES } from '@luft/settings-pages';

const FOLDERS = [fileURLToPath(new URL('../../../packages/web/settings-pages/locales', import.meta.url))];

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Usage: pages.ts FOLDER');

const translate = (locale: string) => {
	const catalog = new Catalog(locale, merged(FOLDERS, locale));
	return (id: string) => catalog.format(id);
};
const english = translate(SOURCE_LOCALE);

mkdirSync(folder, { recursive: true });
for (const locale of LOCALES) {
	const t = translate(locale);
	const pages = PAGES.map((page) => ({
		id: page.id,
		title: t(page.title),
		symbol: page.symbol,
		keywords: [...new Set(pageKeywords(page, false, t, locale === SOURCE_LOCALE ? undefined : english))]
	}));
	writeFileSync(join(folder, `${locale}.json`), JSON.stringify(pages));
}
