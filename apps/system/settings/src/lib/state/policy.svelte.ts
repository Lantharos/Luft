import { commands, events, type Confinement, type Policy } from '#lib/bindings.js';

class PolicyState {
	current = $state<Policy | null>(null);
	confinement = $state<Confinement | null>(null);
	readonly ready: Promise<void>;

	constructor() {
		void events.policyChanged((policy) => {
			this.current = policy;
			void this.#confine();
		});
		this.ready = Promise.all([commands.policy().then((policy) => (this.current = policy)), this.#confine()]).then(() => {});
	}

	async #confine() {
		this.confinement = await commands.confinement();
	}
}

export const policy = new PolicyState();
