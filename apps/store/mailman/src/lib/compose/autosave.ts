import { commands, type Composition } from '#lib/bindings.js';
import { toasts } from '#lib/shell/toasts.svelte.js';

const INTERVAL = 1000;

/** Keeps the mail being written on disk, at once when it first changes and then no more than once a second. */
export class Autosave {
	private writing: Promise<unknown> = Promise.resolve();
	private timer = 0;
	private stale = false;
	private held = false;

	constructor(private readonly latest: () => Composition) {}

	touch() {
		this.stale = true;
		if (!this.held && !this.timer) this.write();
	}

	/** Stops keeping changes while something else takes the mail over, so what was kept can't come back afterwards. */
	async hold() {
		this.held = true;
		this.rest();
		await this.writing;
	}

	/** Carries on after the mail wasn't taken over. */
	async release() {
		this.held = false;
		if (this.stale) this.write();
		await this.writing;
	}

	/** Starts over for another mail. */
	reset() {
		this.held = false;
		this.stale = false;
		this.rest();
	}

	private write() {
		this.stale = false;
		const composition = this.latest();
		this.writing = this.writing.then(() => commands.keepUnfinished({ composition })).catch(toasts.fail);
		this.rest();
		this.timer = window.setTimeout(() => {
			this.timer = 0;
			if (this.stale) this.write();
		}, INTERVAL);
	}

	private rest() {
		clearTimeout(this.timer);
		this.timer = 0;
	}
}
