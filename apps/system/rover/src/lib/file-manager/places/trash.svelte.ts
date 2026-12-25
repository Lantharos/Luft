import type { TrashContents } from '#lib/bindings.js';

const EMPTY: TrashContents = { items: [], locations: [] };

/** Every drive has a trash of its own, and one of them shows at a time. */
export class TrashState {
	contents = $state.raw<TrashContents>(EMPTY);
	#chosen = $state<string | null>(null);

	locations = $derived(this.contents.locations);
	location = $derived(this.locations.find((location) => location.path === this.#chosen)?.path ?? this.locations[0]?.path ?? null);
	items = $derived(this.contents.items.filter((item) => item.trashPath === this.location));

	choose(location: string) {
		this.#chosen = location;
	}

	clear() {
		this.contents = EMPTY;
	}
}
