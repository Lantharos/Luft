const DAY = 24 * 60 * 60;
const YEAR_2000 = 946_728_000;
const TILT = 23.4397;
const HORIZON = -0.833;

const sine = (degrees: number) => Math.sin((degrees * Math.PI) / 180);
const cosine = (degrees: number) => Math.cos((degrees * Math.PI) / 180);
const degrees = (radians: number) => (radians * 180) / Math.PI;

export function sunNear(time: number, latitude: number, longitude: number) {
	const solarDay = Math.round((time - YEAR_2000) / DAY + longitude / 360) - longitude / 360;
	const anomaly = 357.5291 + 0.98560028 * solarDay;
	const centre = 1.9148 * sine(anomaly) + 0.02 * sine(2 * anomaly) + 0.0003 * sine(3 * anomaly);
	const along = anomaly + centre + 282.9372;
	const noon = YEAR_2000 + (solarDay + 0.0053 * sine(anomaly) - 0.0069 * sine(2 * along)) * DAY;
	const declination = degrees(Math.asin(sine(along) * sine(TILT)));
	const height = (sine(HORIZON) - sine(latitude) * sine(declination)) / (cosine(latitude) * cosine(declination));
	const half = (degrees(Math.acos(Math.min(1, Math.max(-1, height)))) / 360) * DAY;
	return { sunrise: Math.round(noon - half), sunset: Math.round(noon + half) };
}

export function daylight(time: number, latitude: number, longitude: number) {
	const { sunrise, sunset } = sunNear(time, latitude, longitude);
	return time >= sunrise && time < sunset;
}
