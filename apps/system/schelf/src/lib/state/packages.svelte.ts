import { commands } from '#lib/bindings.js';

class PackagesState {
	/** Why this computer can't have system packages or extensions, if it can't. */
	unavailable = $state<string | null>(null);

	constructor() {
		void commands.packagesUnavailable().then((reason) => (this.unavailable = reason));
	}
}

export const packages = new PackagesState();
