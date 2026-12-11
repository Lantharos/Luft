import { commands, events } from '#lib/bindings.js';

const HISTORY = 28;
const FLOOR_DECIBELS = -60;

export const loudness = (peak: number) => (peak > 0 ? Math.max(0, 1 - (20 * Math.log10(peak)) / FLOOR_DECIBELS) : 0);

export class Meters {
	output = $state.raw<number[]>(Array(HISTORY).fill(0));
	input = $state(0);

	start() {
		const stop = events.soundLevel(({ direction, peak }) => {
			if (direction === 'output') this.output = [...this.output.slice(1 - HISTORY), loudness(peak)];
			else this.input = loudness(peak);
		});
		const follow = () => {
			const enabled = !document.hidden;
			if (!enabled) this.reset();
			void commands.soundMeter({ enabled });
		};
		document.addEventListener('visibilitychange', follow);
		follow();
		return () => {
			stop();
			document.removeEventListener('visibilitychange', follow);
			void commands.soundMeter({ enabled: false });
		};
	}

	private reset() {
		this.output = Array(HISTORY).fill(0);
		this.input = 0;
	}
}
