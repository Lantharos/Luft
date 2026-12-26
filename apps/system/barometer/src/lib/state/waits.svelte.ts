import type { Wait } from '#lib/bindings.js';
import type { Backend } from '#lib/bridge/types.js';

class WaitStore {
	list = $state.raw<Wait[]>([]);

	start(backend: Backend) {
		backend.onWaits((list) => (this.list = list));
	}
}

export const waits = new WaitStore();
