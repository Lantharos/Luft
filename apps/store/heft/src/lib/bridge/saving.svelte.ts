import { errorText } from '@luft/ui';

const RETRY_AFTER = 5000;

class Saving {
	/** Why the last write failed, a new one each time it does. */
	failure: { reason: string } | null = $state.raw(null);
	private readonly behind = new Set<WriteQueue>();
	private timer = 0;

	isBehind(queue: WriteQueue) {
		return this.behind.has(queue);
	}

	fellBehind(queue: WriteQueue, error: unknown) {
		console.error('Heft could not save', error);
		this.behind.add(queue);
		this.failure = { reason: errorText(error) };
		clearTimeout(this.timer);
		this.timer = window.setTimeout(() => void this.retry(), RETRY_AFTER);
	}

	caughtUp(queue: WriteQueue) {
		if (!this.behind.delete(queue) || this.behind.size) return;
		clearTimeout(this.timer);
		this.failure = null;
	}

	retry() {
		return Promise.all([...this.behind].map((queue) => queue.run()));
	}
}

export const saving = new Saving();

export class WriteQueue {
	private tail: Promise<boolean> = Promise.resolve(true);
	private dropped = false;

	/** `rewrite` puts everything the queue looks after on the disk, which makes up for writes that failed. */
	constructor(public rewrite: () => Promise<unknown>) {}

	/** Gives whether everything up to this write reached the disk. */
	run(write = this.rewrite): Promise<boolean> {
		this.tail = this.tail.then(() => this.attempt(write));
		return this.tail;
	}

	get settled() {
		return this.tail;
	}

	/** Gives up on what isn't written yet, because what it belongs to is gone. */
	drop() {
		this.dropped = true;
		saving.caughtUp(this);
	}

	private async attempt(write: () => Promise<unknown>) {
		if (this.dropped) return true;
		try {
			await (saving.isBehind(this) ? this.rewrite() : write());
		} catch (error) {
			if (!this.dropped) saving.fellBehind(this, error);
			return false;
		}
		saving.caughtUp(this);
		return true;
	}
}
