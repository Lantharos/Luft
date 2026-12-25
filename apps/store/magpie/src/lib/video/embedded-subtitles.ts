import { commands, events } from '#lib/bindings.js';
import type { Cue } from '#lib/bindings.js';

let requests = 0;

/** Reads a subtitle track from inside a video, starting with what's playing now. */
export class EmbeddedSubtitles {
	private reading: { request: number; path: string; id: string; stopListening: () => void } | null = null;

	constructor(private readonly found: (cues: Cue[]) => void) {}

	read(path: string, id: string, position: number) {
		this.stop();
		const request = ++requests;
		const stopListening = events.magpieSubtitles((batch) => {
			if (batch.request !== request) return;
			this.found(batch.cues);
			if (batch.done) this.stop();
		});
		this.reading = { request, path, id, stopListening };
		void commands.readSubtitles({ request, path, id, position });
	}

	seek(position: number) {
		if (this.reading) this.read(this.reading.path, this.reading.id, position);
	}

	stop() {
		if (!this.reading) return;
		this.reading.stopListening();
		void commands.stopSubtitles({ request: this.reading.request });
		this.reading = null;
	}
}
