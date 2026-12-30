import { i18n } from '@luft/i18n';
export { city, dayPeriods, offsetLabel, offsetMinutes, toEpoch, wallTime } from '../../../../../../adler/language/wall';

const timeFormatters = new Map<string, Intl.DateTimeFormat>();
const regionNames = new Map<string, Intl.DisplayNames>();

function regions() {
	let names = regionNames.get(i18n.formats);
	if (!names) {
		names = new Intl.DisplayNames(i18n.formats, { type: 'region' });
		regionNames.set(i18n.formats, names);
	}
	return names;
}

export const country = (code: string | null) => (code ? (regions().of(code) ?? code) : null);

export function shortTime(zone: string, epoch: number, hour12: boolean) {
	const key = `${i18n.formats}|${zone}|${hour12}`;
	let formatter = timeFormatters.get(key);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat(i18n.formats, { timeZone: zone, hour: 'numeric', minute: '2-digit', hourCycle: hour12 ? 'h12' : 'h23' });
		timeFormatters.set(key, formatter);
	}
	return formatter.format(epoch);
}
