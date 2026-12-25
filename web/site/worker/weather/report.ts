import zoneAt from '@photostructure/tz-lookup';

import { calendar } from './calendar';
import { forecast, type Period } from './forecast';
import { daylight, sunNear } from './sun';

const HOURS = 12;
const DAYS = 7;

function dayOf(start: number, end: number, periods: Period[]) {
	const within = periods.filter(({ time }) => time >= start && time < end);
	return {
		time: start,
		code: Math.max(...within.map(({ code }) => code)),
		high: Math.max(...within.map(({ high }) => high)),
		low: Math.min(...within.map(({ low }) => low))
	};
}

export async function report(latitude: number, longitude: number) {
	const { hours, periods } = await forecast(latitude, longitude);
	const time = Date.now() / 1000;
	const first = Math.max(0, hours.findLastIndex((hour) => hour.time <= time));
	const now = hours[first];
	const midnight = calendar(zoneAt(latitude, longitude));
	const midnights = Array.from({ length: DAYS + 1 }, (_, days) => midnight(time, days));
	const sunOn = (day: number) => sunNear((midnights[day] + midnights[day + 1]) / 2, latitude, longitude);
	return {
		...now,
		...sunOn(0),
		nextSunrise: sunOn(1).sunrise,
		day: daylight(now.time, latitude, longitude),
		hours: hours
			.slice(first, first + HOURS)
			.map(({ time, code, temperature }) => ({ time, code, temperature, day: daylight(time, latitude, longitude) })),
		days: midnights.slice(0, DAYS).map((start, day) => dayOf(start, midnights[day + 1], periods))
	};
}
