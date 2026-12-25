const SOURCE = 'https://api.met.no/weatherapi/locationforecast/2.0/complete';
const NAME = 'Luft/1 https://luft.computer';
const HOUR = 60 * 60;
const KILOMETRES_AN_HOUR = 3.6;
const THUNDER = 95;

const CODES: Record<string, number> = {
	clearsky: 0,
	fair: 1,
	partlycloudy: 2,
	cloudy: 3,
	fog: 45,
	lightrain: 61,
	rain: 63,
	heavyrain: 65,
	lightsleet: 66,
	sleet: 67,
	heavysleet: 67,
	lightsleetshowers: 66,
	sleetshowers: 67,
	heavysleetshowers: 67,
	lightsnow: 71,
	snow: 73,
	heavysnow: 75,
	lightrainshowers: 80,
	rainshowers: 81,
	heavyrainshowers: 82,
	lightsnowshowers: 85,
	snowshowers: 85,
	heavysnowshowers: 86
};

interface Ahead {
	summary: { symbol_code: string };
	details: { precipitation_amount: number; air_temperature_max: number; air_temperature_min: number };
}

interface Step {
	time: string;
	data: {
		instant: { details: { air_temperature: number; wind_speed: number } };
		next_1_hours?: Ahead;
		next_6_hours?: Ahead;
	};
}

export interface Hour {
	time: number;
	code: number;
	temperature: number;
	precipitation: number;
	wind: number;
}

export interface Period {
	time: number;
	code: number;
	high: number;
	low: number;
}

function codeOf({ summary }: Ahead) {
	const [weather] = summary.symbol_code.split('_');
	const code = weather.endsWith('andthunder') ? THUNDER : CODES[weather];
	if (code === undefined) throw new Error(`MET Norway sent the unknown symbol ${weather}`);
	return code;
}

export async function forecast(latitude: number, longitude: number) {
	const response = await fetch(`${SOURCE}?lat=${latitude}&lon=${longitude}`, { headers: { 'user-agent': NAME } });
	if (!response.ok) throw new Error(`MET Norway answered ${response.status}`);
	const { properties }: { properties: { timeseries: Step[] } } = await response.json();
	const hours: Hour[] = [];
	const periods: Period[] = [];
	for (const { time, data } of properties.timeseries) {
		const start = Date.parse(time) / 1000;
		const { air_temperature: temperature, wind_speed } = data.instant.details;
		if (data.next_1_hours) {
			const code = codeOf(data.next_1_hours);
			const precipitation = data.next_1_hours.details.precipitation_amount;
			hours.push({ time: start, code, temperature, precipitation, wind: wind_speed * KILOMETRES_AN_HOUR });
			periods.push({ time: start, code, high: temperature, low: temperature });
		} else if (data.next_6_hours) {
			const { air_temperature_max: high, air_temperature_min: low } = data.next_6_hours.details;
			periods.push({ time: start + 3 * HOUR, code: codeOf(data.next_6_hours), high, low });
		}
	}
	return { hours, periods };
}
