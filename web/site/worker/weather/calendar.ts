const DAY = 24 * 60 * 60;

export function calendar(timeZone: string) {
	const clock = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'medium' });
	const shown = (time: number) => Date.parse(`${clock.format(time * 1000).replace(' ', 'T')}Z`) / 1000;
	const ahead = (time: number) => shown(time) - time;
	return (time: number, days: number) => {
		const midnight = (Math.floor(shown(time) / DAY) + days) * DAY;
		return midnight - ahead(midnight - ahead(midnight));
	};
}
