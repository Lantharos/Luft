import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { covers } from './graph';

const I18N = 'packages/i18n';

type Component = { mask: string; sources: string[] };

const components: Component[] = JSON.parse(readFileSync(`${I18N}/components.json`, 'utf8'));
const read = [I18N, ...components.flatMap(({ mask, sources }) => [dirname(dirname(mask)), ...sources])];

export const touchesTranslations = (changed: string[]) => changed.some((file) => read.some((path) => covers(path, file)));

export const withTranslations = (web: string[], changed: string[]) =>
	touchesTranslations(changed) && !web.includes(I18N) ? [...web, I18N] : web;
