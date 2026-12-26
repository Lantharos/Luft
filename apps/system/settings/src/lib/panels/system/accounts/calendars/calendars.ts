import { t } from '@luft/i18n';
import type { CalendarInfo, CalendarProblem } from '#lib/bindings.js';

const NAMED = [
	{ color: '#4f7cff', name: 'settings-calendars-color-blue' },
	{ color: '#12a594', name: 'settings-calendars-color-teal' },
	{ color: '#30a46c', name: 'settings-calendars-color-green' },
	{ color: '#f5a524', name: 'settings-calendars-color-amber' },
	{ color: '#e5484d', name: 'settings-calendars-color-red' },
	{ color: '#e93d82', name: 'settings-calendars-color-pink' },
	{ color: '#8e4ec6', name: 'settings-calendars-color-purple' },
	{ color: '#978365', name: 'settings-calendars-color-brown' }
];

const PROBLEMS: Record<CalendarProblem, string> = {
	offline: 'settings-calendars-problem-offline',
	unavailable: 'settings-calendars-problem-unavailable',
	signIn: 'settings-calendars-problem-sign-in',
	refused: 'settings-calendars-problem-refused',
	gone: 'settings-calendars-problem-gone',
	notCalendar: 'settings-calendars-problem-not-calendar',
	unprotected: 'settings-calendars-problem-unprotected',
	unreadable: 'settings-calendars-problem-unreadable',
	failed: 'settings-calendars-problem-failed'
};

export const explain = (problem: unknown) => t(PROBLEMS[problem as CalendarProblem] ?? PROBLEMS.failed);

export const namedColors = () => NAMED.map(({ color, name }) => ({ value: color, label: t(name), color }));

export const unusedColor = (calendars: CalendarInfo[]) => (NAMED.find(({ color }) => calendars.every((calendar) => calendar.color !== color)) ?? NAMED[0]).color;

export function colorChoices(current: string) {
	const named = namedColors();
	return named.some(({ value }) => value === current) ? named : [...named, { value: current, label: t('settings-calendars-color-own'), color: current }];
}

const PERSONAL = 'local';

export const deletable = ({ id, source }: CalendarInfo) => source.kind === 'local' && id !== PERSONAL;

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
