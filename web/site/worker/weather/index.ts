import { refused, shared } from '../shared';
import { report } from './report';

const TENTHS = /^-?\d{1,3}\.\d$/;
const LIFETIME = { fresh: 30 * 60, kept: 6 * 60 * 60 };

function degrees(text: string | null, furthest: number) {
	if (!text || !TENTHS.test(text) || Math.abs(Number(text)) > furthest) return null;
	return Number(text).toFixed(1);
}

export function weather(url: URL, context: ExecutionContext) {
	const latitude = degrees(url.searchParams.get('lat'), 90);
	const longitude = degrees(url.searchParams.get('lon'), 180);
	if (!latitude || !longitude) return refused(400, 'lat and lon are degrees with one decimal, such as lat=48.2&lon=16.4.');
	return shared(`${url.origin}/api/weather?lat=${latitude}&lon=${longitude}`, LIFETIME, context, () =>
		report(Number(latitude), Number(longitude))
	);
}
