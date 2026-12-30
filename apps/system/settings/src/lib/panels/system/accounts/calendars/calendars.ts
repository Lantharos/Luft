import { t } from '@luft/i18n';
import type { CalendarInfo, CalendarProblem } from '#lib/bindings.js';
import { NAMED, PROBLEMS } from '../../../../../../adler/accounts/online/calendar';
export { unusedColor, deletable } from '../../../../../../adler/accounts/online/calendar';

export const explain = (problem: unknown) => t(PROBLEMS[problem as CalendarProblem] ?? PROBLEMS.failed);

export const namedColors = () => NAMED.map(({ color, name }) => ({ value: color, label: t(name), color }));

export function colorChoices(current: string) {
	const named = namedColors();
	return named.some(({ value }) => value === current) ? named : [...named, { value: current, label: t('settings-calendars-color-own'), color: current }];
}

export const titleOf = (calendar: CalendarInfo) => calendar.title || t('settings-calendars-personal');

export function sourceOf({ source }: CalendarInfo): string {
	switch (source.kind) {
		case 'local':
			return t('settings-calendars-on-this-computer');
		case 'account':
			return source.name;
		case 'subscription':
			return URL.parse(source.url)?.host ?? source.url;
	}
}
