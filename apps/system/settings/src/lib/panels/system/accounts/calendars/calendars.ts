import { t } from '@luft/i18n';
import type { CalendarInfo } from '#lib/bindings.js';

const NAMED = { blue: '#4f7cff', teal: '#12a594', green: '#30a46c', amber: '#f5a524', red: '#e5484d', pink: '#e93d82', purple: '#8e4ec6', brown: '#978365' };

export function colorChoices(current: string) {
	const named = Object.entries(NAMED).map(([name, color]) => ({ value: color, label: t(`settings-calendars-color-${name}`), color }));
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
