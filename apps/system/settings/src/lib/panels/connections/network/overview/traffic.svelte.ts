import { commands } from '#lib/bindings.js';

const SAMPLES = 40;
const INTERVAL = 1000;

export class Traffic {
	down = $state.raw<number[]>([]);
	up = $state.raw<number[]>([]);
	#last: { received: number; sent: number; at: number } | null = null;

	follow(device: string) {
		this.down = [];
		this.up = [];
		this.#last = null;
		const sample = async () => {
			if (document.hidden) return void (this.#last = null);
			const { received, sent } = await commands.networkTraffic({ device });
			const at = performance.now();
			const last = this.#last;
			this.#last = { received, sent, at };
			if (!last) return;
			const seconds = (at - last.at) / 1000;
			this.down = [...this.down, Math.max(0, received - last.received) / seconds].slice(-SAMPLES);
			this.up = [...this.up, Math.max(0, sent - last.sent) / seconds].slice(-SAMPLES);
		};
		void sample();
		const timer = setInterval(sample, INTERVAL);
		return () => clearInterval(timer);
	}
}
